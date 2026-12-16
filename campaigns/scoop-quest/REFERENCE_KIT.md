# SCOOP QUEST — Reference kit

## Creative direction
A small, premium 16-bit ice-cream arcade, not a cartoon landing page with a game tacked on. Warm cream background, deep plum outlines, pink and mint shop awnings, golden rewards. Use the actual brand logo/assets when supplied. Hero line: PLAY. SCOOP. SAVE. Arabic option: العب، لمّ السكوبات، واكسب خصمك.

Open `reference-board.html` locally to see an original layout study, palette and illustrated UI. It is a visual reference, not a playable game. The icons and game illustration are inline vector/pixel-style mockups, not a finished production sprite sheet.

## External asset and technical references
- Kenney Pixel Platformer — https://kenney.nl/assets/pixel-platformer — CC0, environment and prototyping assets.
- Kenney Food Expansion — https://kenney.nl/assets/pixel-platformer-food-expansion — CC0, food collectible inspiration and starter assets.
- Lospec pastel palettes — https://lospec.com/palette-list/tag/pastel — colour research; verify individual asset terms before reuse.
- Phaser documentation — https://www.phaser.io/oss/docs — browser game framework and technical reference.
- Phaser Arcade Physics — https://phaser.io/oss/docs/phaser/concepts/physics/arcade — simple collision reference; deterministic reward simulation still needs explicit implementation.

External assets are linked, not bundled. Use original branded character art; do not copy another game's logo or characters.

## Asset production checklist
| Asset | Logical size | Frames / variants |
|---|---|---|
| Cone mascot | 32×32 | idle 4, run 6, catch 3, hurt 3, win 6 |
| Scoop collectibles | 16×16 | strawberry, vanilla, mint, chocolate |
| Golden scoop | 16×16 | 4 shimmer frames |
| Heat hazard | 24×24 | 4 animation frames |
| Shop front and town tiles | 32×32 grid | 3 parallax layers |
| Hearts and HUD icons | 16×16 | filled, empty, timer, score |
| Reward ticket | responsive UI | win 10%, win 15%, unavailable |
| Sound | short OGG/MP3 | catch, bonus, hit, countdown, win, lose |

Use transparent PNGs, a consistent palette, nearest-neighbour sampling and JSON frame coordinates. Test sprite silhouettes at actual screen size. Avoid using final artwork from the visual mockup as a production sprite atlas without adapting it.

## Funnel and sample copy
Social post: Think you can handle 45 seconds of scoop madness? Play SCOOP QUEST and earn up to 15% off your next order. Terms apply.
Arabic: عندك ٤٥ ثانية تلمّ السكوبات! العب SCOOP QUEST واكسب خصم لحد ١٥٪ على طلبك. الشروط تطبق.
Game CTA: PLAY NOW / العب دلوقتي.
Win CTA: CLAIM REWARD → COPY CODE → SHOP NOW.
Loss CTA: TRY AGAIN. Never promise a coupon after failure.

## Proposed campaign defaults (not approved live offers)
45 seconds, 3 lives, 180 points = 10%, 280 = 15%, one reward per verified customer per campaign, 72-hour expiry, minimum order EGP 100, non-stackable. Merchant must set claim cap and discount budget based on gross margin, and playtest scoring before launch. Include any actual exclusions and terms before play. The configuration file starts disabled.

## Handoff
Give MASTER_PROMPT.md, this reference kit, reference-board.html and campaign-config.json to the coding agent together with the existing store repository, original logo, actual checkout platform documentation and approved offer economics. Do not send live credentials in the prompt.
