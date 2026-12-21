<?php

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SettingAutoTranslateTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.translation.driver' => 'google']);

        // Terjemahan palsu: "EN(<teks>)" supaya mudah dicek.
        Http::fake(function (Request $request) {
            parse_str($request->body(), $form);

            return Http::response([[['EN('.$form['q'].')', $form['q']]]]);
        });
    }

    private function row(string $key, string $locale): mixed
    {
        return Setting::query()->where(['group' => 'home', 'key' => $key, 'locale' => $locale])->first()?->castValue();
    }

    private function seedSetting(string $key, mixed $id, mixed $en, string $type): void
    {
        foreach (['id' => $id, 'en' => $en] as $locale => $value) {
            Setting::create([
                'group' => 'home', 'key' => $key, 'locale' => $locale, 'type' => $type,
                'value' => $type === 'json' ? json_encode($value) : $value,
            ]);
        }
    }

    private function save(array $settings, bool $auto = true)
    {
        return $this->actingAs(User::factory()->create())
            ->put(route('admin.settings.update'), ['settings' => $settings, 'auto_translate' => $auto]);
    }

    public function test_only_changed_text_is_translated_and_manual_translation_kept(): void
    {
        $this->seedSetting('hero_title', 'Judul lama', 'Old title', 'string');
        $this->seedSetting('hero_subtitle', 'Sub lama', 'Hand-polished subtitle', 'string');

        $this->save([
            ['group' => 'home', 'key' => 'hero_title', 'locale' => 'id', 'type' => 'string', 'value' => 'Judul baru'],
            ['group' => 'home', 'key' => 'hero_subtitle', 'locale' => 'id', 'type' => 'string', 'value' => 'Sub lama'],
        ])->assertSessionHas('success');

        $this->assertSame('EN(Judul baru)', $this->row('hero_title', 'en'));
        $this->assertSame('Hand-polished subtitle', $this->row('hero_subtitle', 'en'));
    }

    public function test_json_cards_translate_changed_fields_and_keep_names_media(): void
    {
        $this->seedSetting('values', [
            ['name' => 'Excellence', 'body' => 'Kualitas', 'image' => '/a.jpg'],
            ['name' => 'Integrity', 'body' => 'Kepercayaan', 'image' => '/b.jpg'],
        ], [
            ['name' => 'Excellence', 'body' => 'Quality (manual)', 'image' => '/a.jpg'],
            ['name' => 'Integrity', 'body' => 'Trust (manual)', 'image' => '/b.jpg'],
        ], 'json');

        $this->save([[
            'group' => 'home', 'key' => 'values', 'locale' => 'id', 'type' => 'json', 'value' => [
                ['name' => 'Excellence', 'body' => 'Kualitas', 'image' => '/a2.jpg'],
                ['name' => 'Integritas', 'body' => 'Kepercayaan penuh', 'image' => '/b.jpg'],
            ],
        ]]);

        $this->assertSame([
            ['name' => 'Excellence', 'body' => 'Quality (manual)', 'image' => '/a2.jpg'],
            ['name' => 'Integritas', 'body' => 'EN(Kepercayaan penuh)', 'image' => '/b.jpg'],
        ], $this->row('values', 'en'));
    }

    public function test_editing_english_translates_to_indonesian(): void
    {
        $this->seedSetting('hero_title', 'Judul', 'Title', 'string');

        $this->save([
            ['group' => 'home', 'key' => 'hero_title', 'locale' => 'en', 'type' => 'string', 'value' => 'New title'],
        ]);

        $this->assertSame('EN(New title)', $this->row('hero_title', 'id'));
        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'sl=en&tl=id'));
    }

    public function test_turned_off_does_not_touch_other_language(): void
    {
        $this->seedSetting('hero_title', 'Judul', 'Title', 'string');

        $this->save([
            ['group' => 'home', 'key' => 'hero_title', 'locale' => 'id', 'type' => 'string', 'value' => 'Judul baru'],
        ], auto: false);

        $this->assertSame('Title', $this->row('hero_title', 'en'));
        Http::assertNothingSent();
    }

    public function test_translation_failure_still_saves_source(): void
    {
        Http::swap(new \Illuminate\Http\Client\Factory);
        Http::fake(['*' => Http::response('down', 503)]);
        $this->seedSetting('hero_title', 'Judul', 'Title', 'string');

        $this->save([
            ['group' => 'home', 'key' => 'hero_title', 'locale' => 'id', 'type' => 'string', 'value' => 'Judul baru'],
        ])->assertSessionHas('error');

        $this->assertSame('Judul baru', $this->row('hero_title', 'id'));
        $this->assertSame('Title', $this->row('hero_title', 'en'));
    }
}
