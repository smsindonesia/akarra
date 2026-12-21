<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Menerjemahkan teks ID <-> EN untuk konten halaman di panel admin.
 *
 * Driver:
 *  - "deepl"  : resmi, dipakai otomatis kalau DEEPL_API_KEY diisi di .env.
 *  - "google" : endpoint publik Google Translate (tanpa API key). Gratis,
 *               tapi tidak resmi — cukup untuk admin yang menyimpan sesekali.
 *
 * Hasil terjemahan di-cache 30 hari supaya teks yang sama tidak
 * diterjemahkan berulang kali.
 */
class TranslationService
{
    public function driver(): string
    {
        $driver = (string) config('services.translation.driver', 'auto');

        if ($driver === 'auto') {
            return config('services.deepl.key') ? 'deepl' : 'google';
        }

        return $driver;
    }

    /**
     * @param  array<int, string>  $texts
     * @return array<int, string>  urutan & index sama dengan $texts
     *
     * @throws RuntimeException kalau layanan terjemahan gagal
     */
    public function translateMany(array $texts, string $from, string $to): array
    {
        $driver = $this->driver();
        $results = [];
        $pending = [];

        foreach ($texts as $i => $text) {
            $cached = Cache::get($this->cacheKey($driver, $from, $to, $text));

            if (is_string($cached)) {
                $results[$i] = $cached;
            } else {
                $pending[$i] = $text;
            }
        }

        if ($pending !== []) {
            $translated = $driver === 'deepl'
                ? $this->deepl($pending, $from, $to)
                : $this->google($pending, $from, $to);

            foreach ($pending as $i => $text) {
                $out = $translated[$i] ?? null;

                if (! is_string($out) || trim($out) === '') {
                    throw new RuntimeException('Terjemahan kosong dari layanan '.$driver.'.');
                }

                Cache::put($this->cacheKey($driver, $from, $to, $text), $out, now()->addDays(30));
                $results[$i] = $out;
            }
        }

        ksort($results);

        return $results;
    }

    private function cacheKey(string $driver, string $from, string $to, string $text): string
    {
        return 'akarra.tr.'.$driver.'.'.$from.'.'.$to.'.'.md5($text);
    }

    /**
     * @param  array<int, string>  $texts
     * @return array<int, string>
     */
    private function google(array $texts, string $from, string $to): array
    {
        $responses = Http::pool(function ($pool) use ($texts, $from, $to) {
            $requests = [];

            foreach ($texts as $i => $text) {
                $requests[] = $pool->as((string) $i)
                    ->asForm()
                    ->timeout(20)
                    ->retry(2, 500, throw: false)
                    ->post('https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl='.$from.'&tl='.$to, [
                        'q' => $text,
                    ]);
            }

            return $requests;
        });

        $out = [];

        foreach ($texts as $i => $text) {
            $response = $responses[(string) $i] ?? null;

            if (! $response instanceof \Illuminate\Http\Client\Response || ! $response->successful()) {
                throw new RuntimeException('Google Translate tidak bisa dihubungi.');
            }

            $segments = $response->json(0);

            if (! is_array($segments)) {
                throw new RuntimeException('Format jawaban Google Translate tidak dikenali.');
            }

            $out[$i] = collect($segments)->map(fn ($seg) => is_array($seg) ? ($seg[0] ?? '') : '')->implode('');
        }

        return $out;
    }

    /**
     * @param  array<int, string>  $texts
     * @return array<int, string>
     */
    private function deepl(array $texts, string $from, string $to): array
    {
        $key = (string) config('services.deepl.key');
        $base = str_ends_with($key, ':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
        $target = $to === 'en' ? 'EN-US' : strtoupper($to);

        $indexes = array_keys($texts);
        $out = [];

        foreach (array_chunk($indexes, 50) as $chunk) {
            $response = Http::withHeaders(['Authorization' => 'DeepL-Auth-Key '.$key])
                ->timeout(30)
                ->retry(2, 500, throw: false)
                ->post($base.'/v2/translate', [
                    'text' => array_map(fn ($i) => $texts[$i], $chunk),
                    'source_lang' => strtoupper($from),
                    'target_lang' => $target,
                ]);

            if (! $response->successful()) {
                throw new RuntimeException('DeepL gagal ('.$response->status().').');
            }

            foreach ($chunk as $n => $i) {
                $out[$i] = $response->json("translations.$n.text");
            }
        }

        return $out;
    }
}
