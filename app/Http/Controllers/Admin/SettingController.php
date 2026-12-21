<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Setting\UpdateSettingRequest;
use App\Models\Setting;
use App\Services\HtmlSanitizerService;
use App\Services\TranslationService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class SettingController extends Controller
{
    /** Sama seperti pola di resources/js/components/admin/MediaListField.jsx — harus tetap sinkron. */
    private const IMAGE_KEY_PATTERN = '/image|photo|portrait|logo|favicon|cover/i';

    private const VIDEO_KEY_PATTERN = '/video/i';

    private const GALLERY_KEY_PATTERN = '/gallery/i';

    /**
     * Field yang isinya bukan kalimat (nama diri, link, kode) — tidak
     * diterjemahkan; kalau diubah, nilainya disalin apa adanya ke bahasa lain.
     */
    private const LITERAL_KEY_PATTERN = '/^(name|url|path|href|link|slug|icon|platform|email|whatsapp|twitter_handle|site_name)$/i';

    /** Antrian teks yang akan diterjemahkan dalam satu kali simpan. */
    private array $queue = [];

    public function __construct(
        private readonly HtmlSanitizerService $sanitizer,
        private readonly TranslationService $translator,
    ) {}

    public function index(Request $request): Response
    {
        $groups = config('akarra.setting_groups');
        $activeGroup = $request->query('group');

        if (! in_array($activeGroup, $groups, true)) {
            $activeGroup = $groups[0];
        }

        $activeLocale = $request->query('locale');

        if (! in_array($activeLocale, ['id', 'en'], true)) {
            $activeLocale = 'id';
        }

        return Inertia::render('Admin/Settings/Index', [
            'settings' => Setting::grouped($activeLocale),
            'groups' => $groups,
            'activeGroup' => $activeGroup,
            'activeLocale' => $activeLocale,
        ]);
    }

    /**
     * Menyimpan banyak pengaturan sekaligus dalam satu transaksi, supaya satu
     * tab pengaturan tidak pernah tersimpan setengah jadi.
     */
    public function update(UpdateSettingRequest $request): RedirectResponse
    {
        $items = array_map(function (array $item) {
            $item['type'] = $item['type'] ?? 'string';

            if ($item['type'] === 'html') {
                $item['value'] = $this->sanitizer->plain(is_string($item['value']) ? $item['value'] : '');
            }

            return $item;
        }, $request->validated('settings'));

        // Terjemahan dihitung SEBELUM transaksi: memanggil layanan luar di
        // dalam transaksi DB bisa menahan kunci tabel lama. Kalau layanan
        // terjemahan gagal, simpanan tetap jalan — hanya bahasa lain yang
        // tidak ikut diperbarui, dan admin diberi tahu.
        $mirrors = [];
        $warning = null;

        if ($request->boolean('auto_translate')) {
            try {
                $mirrors = $this->buildTranslations($items);
            } catch (\Throwable $e) {
                report($e);
                $mirrors = [];
                $warning = 'Perubahan tersimpan, tapi terjemahan otomatis gagal (layanan terjemahan tidak bisa dihubungi). Bahasa lain belum ikut berubah — coba simpan lagi nanti atau isi manual.';
            }
        }

        DB::transaction(function () use ($items, $mirrors) {
            foreach ($items as $index => $item) {
                $type = $item['type'];
                $rawValue = $item['value'];

                Setting::updateOrCreate(
                    ['group' => $item['group'], 'key' => $item['key'], 'locale' => $item['locale']],
                    ['value' => $this->encode($type, $rawValue), 'type' => $type],
                );

                if (array_key_exists($index, $mirrors)) {
                    Setting::updateOrCreate(
                        ['group' => $item['group'], 'key' => $item['key'], 'locale' => $this->otherLocale($item['locale'])],
                        ['value' => $this->encode($type, $mirrors[$index]), 'type' => $type],
                    );
                } else {
                    $this->propagateMediaToOtherLocale($item, $type, $rawValue);
                }
            }
        });

        if ($warning) {
            return back()->with('error', $warning);
        }

        $message = $request->boolean('auto_translate') && $mirrors !== []
            ? 'Perubahan tersimpan dan sudah diterjemahkan otomatis ke '.($items[0]['locale'] === 'id' ? 'English' : 'Indonesia').'.'
            : 'Perubahan tersimpan dan langsung tampil di situs.';

        return back()->with('success', $message);
    }

    private function encode(string $type, mixed $rawValue): string
    {
        return match ($type) {
            'json' => json_encode($rawValue, JSON_UNESCAPED_UNICODE),
            'boolean' => $rawValue ? '1' : '0',
            default => is_scalar($rawValue) ? (string) $rawValue : json_encode($rawValue),
        };
    }

    private function otherLocale(string $locale): string
    {
        return $locale === 'id' ? 'en' : 'id';
    }

    /**
     * Menyusun nilai baru untuk bahasa lain dari setiap field yang BERUBAH.
     * Hanya teks yang berubah yang diterjemahkan; teks lain di bahasa lain
     * (mis. terjemahan yang sudah dirapikan manual) dibiarkan.
     *
     * @return array<int, mixed> index item => nilai untuk locale lain
     */
    private function buildTranslations(array $items): array
    {
        $this->queue = [];
        $planned = [];

        foreach ($items as $index => $item) {
            if (! in_array($item['type'], ['string', 'html', 'json'], true)) {
                continue;
            }

            $where = ['group' => $item['group'], 'key' => $item['key']];
            $oldRow = Setting::query()->where($where + ['locale' => $item['locale']])->first();
            $targetRow = Setting::query()->where($where + ['locale' => $this->otherLocale($item['locale'])])->first();

            $old = $oldRow?->castValue();
            $target = $targetRow?->castValue();
            $new = $item['value'];

            $unchanged = json_encode($new, JSON_UNESCAPED_UNICODE) === json_encode($old, JSON_UNESCAPED_UNICODE);

            if ($unchanged && $targetRow !== null) {
                continue;
            }

            $planned[$index] = $this->plan($new, $old, $target, $item['key']);
        }

        if ($this->queue === []) {
            return $planned;
        }

        $from = $items[0]['locale'];
        $translated = $this->translator->translateMany(array_values($this->queue), $from, $this->otherLocale($from));
        $byToken = array_combine(array_keys($this->queue), $translated);

        return array_map(fn ($value) => $this->fillTokens($value, $byToken), $planned);
    }

    /**
     * Berjalan rekursif mengikuti struktur nilai sumber. Teks yang perlu
     * diterjemahkan diganti token sementara (diisi setelah semua teks
     * diterjemahkan sekaligus).
     */
    private function plan(mixed $new, mixed $old, mixed $target, ?string $key): mixed
    {
        if ($key !== null && ($this->isMediaKey($key) || preg_match(self::LITERAL_KEY_PATTERN, $key) === 1)) {
            // Media & nilai literal: sama untuk kedua bahasa. Kalau tidak
            // berubah, nilai bahasa lain dibiarkan.
            return $new === $old && $target !== null ? $target : $new;
        }

        if (is_string($new)) {
            $targetEmpty = ! is_string($target) || trim($target) === '';

            if ($new === $old && ! $targetEmpty) {
                return $target;
            }

            return $this->isTranslatableText($new) ? $this->enqueue($new) : $new;
        }

        if (! is_array($new)) {
            return $new === $old && $target !== null ? $target : $new;
        }

        if (array_is_list($new)) {
            $isObjectList = collect($new)->contains(fn ($item) => is_array($item));

            if (! $isObjectList) {
                // Daftar teks (poin, misi): kalau berubah, diterjemahkan ulang
                // seluruhnya supaya urutan & jumlah barisnya tetap sama.
                if ($new === $old && is_array($target) && $target !== []) {
                    return $target;
                }

                return array_map(
                    fn ($line) => is_string($line) && $this->isTranslatableText($line) ? $this->enqueue($line) : $line,
                    $new,
                );
            }

            // Daftar kartu: dicocokkan per posisi kalau jumlahnya sama di
            // ketiga versi; kalau ada kartu ditambah/dihapus, semua kartu
            // diterjemahkan ulang supaya tidak ada yang tertukar.
            $aligned = is_array($old) && array_is_list($old) && count($old) === count($new)
                && is_array($target) && array_is_list($target) && count($target) === count($new);

            $result = [];

            foreach ($new as $i => $item) {
                $result[$i] = $this->plan($item, $aligned ? $old[$i] : null, $aligned ? $target[$i] : null, null);
            }

            return $result;
        }

        $result = [];

        foreach ($new as $k => $v) {
            $result[$k] = $this->plan(
                $v,
                is_array($old) ? ($old[$k] ?? null) : null,
                is_array($target) ? ($target[$k] ?? null) : null,
                (string) $k,
            );
        }

        return $result;
    }

    private function enqueue(string $text): string
    {
        $token = "\u{0}TR".count($this->queue)."\u{0}";
        $this->queue[$token] = $text;

        return $token;
    }

    private function fillTokens(mixed $value, array $byToken): mixed
    {
        if (is_string($value)) {
            return $byToken[$value] ?? $value;
        }

        if (is_array($value)) {
            return array_map(fn ($v) => $this->fillTokens($v, $byToken), $value);
        }

        return $value;
    }

    /** Teks berisi huruf dan bukan link/email/akun — layak diterjemahkan. */
    private function isTranslatableText(string $text): bool
    {
        $text = trim($text);

        if ($text === '' || ! preg_match('/\p{L}/u', $text)) {
            return false;
        }

        return ! preg_match('~^(https?://|www\.|/|@|mailto:|tel:)~i', $text)
            && ! filter_var($text, FILTER_VALIDATE_EMAIL);
    }

    /**
     * Foto/video bersifat sama untuk kedua bahasa — admin tidak perlu
     * mengunggah dua kali. Field gambar/video (dideteksi dari nama field,
     * termasuk yang bersarang di dalam JSON, mis. `pillars[].image`)
     * disalin ke locale yang lain; field teks di sekitarnya (judul, body,
     * dll) tidak disentuh supaya terjemahan yang sudah ada tidak tertimpa.
     */
    private function propagateMediaToOtherLocale(array $item, string $type, mixed $rawValue): void
    {
        $otherLocale = $item['locale'] === 'id' ? 'en' : 'id';

        if ($type === 'string') {
            if (! $this->isMediaKey($item['key'])) {
                return;
            }

            Setting::updateOrCreate(
                ['group' => $item['group'], 'key' => $item['key'], 'locale' => $otherLocale],
                ['value' => is_scalar($rawValue) ? (string) $rawValue : '', 'type' => 'string'],
            );

            return;
        }

        if ($type !== 'json') {
            return;
        }

        // Kalau field itu SENDIRI adalah field media (mis. `gallery`: daftar
        // URL foto tanpa nama field di tiap item), tidak ada apa pun untuk
        // "dicocokkan berdasarkan nama field" di dalamnya — seluruh isinya
        // memang media, jadi disalin utuh. mergeMedia() di bawah baru
        // relevan untuk JSON yang mencampur teks dan gambar per item
        // (mis. `pillars[].image`, ada `body`/`title` yang harus tetap per
        // bahasa).
        if ($this->isMediaKey($item['key'])) {
            Setting::updateOrCreate(
                ['group' => $item['group'], 'key' => $item['key'], 'locale' => $otherLocale],
                ['value' => json_encode($rawValue, JSON_UNESCAPED_UNICODE), 'type' => 'json'],
            );

            return;
        }

        $other = Setting::query()
            ->where(['group' => $item['group'], 'key' => $item['key'], 'locale' => $otherLocale])
            ->first();

        $otherValue = $other ? json_decode((string) $other->value, true) : null;
        $merged = $this->mergeMedia($rawValue, $otherValue);

        Setting::updateOrCreate(
            ['group' => $item['group'], 'key' => $item['key'], 'locale' => $otherLocale],
            ['value' => json_encode($merged, JSON_UNESCAPED_UNICODE), 'type' => 'json'],
        );
    }

    private function isMediaKey(string $key): bool
    {
        return preg_match(self::IMAGE_KEY_PATTERN, $key) === 1
            || preg_match(self::VIDEO_KEY_PATTERN, $key) === 1
            || preg_match(self::GALLERY_KEY_PATTERN, $key) === 1;
    }

    /**
     * Menyalin nilai dari $source ke $target secara rekursif berdasarkan nama
     * field: field gambar/video/galeri disalin, field lain (teks) di $target
     * dipertahankan apa adanya — kecuali belum ada sama sekali di $target,
     * yang berarti item itu baru dan diisi awal dengan nilai dari $source.
     */
    private function mergeMedia(mixed $source, mixed $target): mixed
    {
        if (! is_array($source)) {
            return $target;
        }

        if (array_is_list($source)) {
            // Daftar objek (mis. pillars, subcards) direkonsiliasi per index
            // supaya field gambar di dalamnya tetap tersinkron. Daftar teks
            // polos (mis. bullets, mission) TIDAK direkonsiliasi per index —
            // tidak ada nama field untuk dicocokkan pada tiap item, jadi
            // mencocokkan berdasarkan posisi saja berisiko: kalau panjang
            // daftar berbeda antar locale (item ditambah/dihapus di salah
            // satu bahasa), rekonsiliasi per index akan memotong atau
            // menimpa teks locale lain dengan null. Daftar seperti ini
            // dibiarkan utuh di locale lain (atau diisi dari source kalau
            // memang belum ada sama sekali).
            $isObjectList = collect($source)->contains(fn ($item) => is_array($item));

            if (! $isObjectList) {
                return is_array($target) && $target !== [] ? $target : $source;
            }

            $result = [];

            foreach ($source as $index => $item) {
                $result[$index] = $this->mergeMedia($item, $target[$index] ?? null);
            }

            return $result;
        }

        $result = is_array($target) ? $target : [];

        foreach ($source as $key => $value) {
            if ($this->isMediaKey((string) $key)) {
                $result[$key] = $value;
            } elseif (is_array($value)) {
                $result[$key] = $this->mergeMedia($value, $result[$key] ?? null);
            } elseif (! array_key_exists($key, $result)) {
                $result[$key] = $value;
            }
        }

        return $result;
    }
}
