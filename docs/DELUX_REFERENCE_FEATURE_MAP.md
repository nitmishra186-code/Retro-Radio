# Public reference audit and Retro Radio feature map

Reference reviewed: [deluxsalon.in](https://deluxsalon.in/), public homepage content and all exposed page sections, 22 December 2026. The public page is a single scrolling radio experience. The text inspection exposed its header controls, live chat, listening player, welcome/about content, FAQ, footer, social links and disclaimer; no separate mobile URL or private/admin interface was publicly available.

| Reference concept | Publicly observed | Retro Radio implementation |
| --- | --- | --- |
| Header and navigation | Brand, theme selector, support action and online count | Retro Radio wordmark, seven persistent Radio Worlds, Rain Mode, page anchors and true connected chat count |
| Hero and listening | Nostalgic radio identity, player and music credits | Original Retro Radio player and original bundled street/rain scene artwork. A previously used market image with another brand's signage remains preserved on disk but is no longer used in the site or shell precache. |
| Theme control | Rain toggle | Existing Rain Mode and original rainy street artwork |
| Live community | Floating Live Chat, name entry, message input | Original floating responsive chat, user-selected name, timestamps, server-sent live messages, presence, rate limiting, reporting and token-protected admin announcements |
| Supporting content | Welcome section, curated radio mood, quotes and FAQ | Original About section, radio worlds, searchable playable library and rights note; no fabricated quotations or invented FAQ claims |
| Contact and social | Contact details and Instagram link | Creator section with owner-provided verified Instagram URL; no email address is published because none was supplied |
| Footer | Brand, playlist/social links, disclaimer and rights note | Full width navigation footer, dynamic copyright year, verified Instagram, meaningful Privacy Policy and Terms pages, and music rights disclaimer |
| Mobile use | The reference describes browser/mobile listening | Responsive cards, full page sections, chat drawer and footer; screenshot review remains pending because this workspace has no working browser capture runtime |

The implementation uses its own copy, graphics, layout and styling. It does not reproduce the reference identity, artwork, code, exact copy, promotional blocks, or claims about visitor volume. No external chat vendor was added: live updates use the Express server's existing Node process with Server-Sent Events. Messages and reports are process-memory only and are cleared on restart. Connected chat clients are counted from open event streams; the number is specific to this running server process.

## Checklist

- [x] Homepage, navigation, hero/player, theme selector and below-hero sections reviewed.
- [x] Chat, floating controls, contact/social, footer and rights messaging reviewed.
- [x] Reference concepts mapped above with original Retro Radio implementations.
- [ ] Full desktop and mobile browser screenshots reviewed after implementation. The workspace has no usable browser automation/capture runtime, and the available Edge launch shim did not generate screenshots.
- [ ] Each Radio World and the player, queue, chat states, creator section, footer and Rain Mode captured for delivery; requires a working browser capture runtime.
