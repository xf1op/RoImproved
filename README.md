# RoImproved

**A lightweight, privacy-conscious browser extension that improves the Roblox website.**

RoImproved adds optional quality-of-life improvements, account controls and interface customizations to Roblox. Each feature can be enabled or disabled individually through the extension settings.

The project is independently developed and is not affiliated with Roblox Corporation.

## Features

### Animations
- **Shimmer removal** – Removes loading shimmer animations.

### Page cleanup
- **Clean Home page** – Removes unnecessary sections from the Roblox homepage.
- **Remove bottom section** – Removes the bottom Roblox support section.

### Game Links
- **Remove tracking parameters** – Removes selected tracking parameters from Roblox links.

### Search
- **User search** – Find Roblox users by username in searcbar/friendslists including banned accounts.

### Sidebar
- **Minimize sidebar** - Collapse and expand the Roblox sidebar.
- **Enable button modification** - Enable modification of the sidebar buttons.
- Choose what buttons will appear on the sidebar.
- (idk how to add avatar/event cards without making them static)

### Game cards
- **Quick Join** - Adds a button to the game cards on home page.
- **Public &amp; private server lists** - Adds server list buttons for public and private servers.

### Account controls (topbar)
- Voice chat status indicator.
- Inventory and account-status privacy controls.
- Separate game, party and direct chat settings.
- Advertising preferences.

### Profiles and inventories
- Profile outfits button.
- Correct badge order displayed.
- Correct favorite games sorting.

### Transactions
- Scan spent and earned Robux transaction history.
- Calculate total Robux and transactions.
- Automatic full scan of transactions (max 9.900-10.000).

### Avatar editor
- Increased accessory limit to 10.
- Deferred apply and preview functionality. (still wip)
- Accessory adjustment editor.

## Installation

RoImproved is distributed as an unpacked Chromium extension.
1. Download or clone this repository.
2. Extract the downloaded archive, if applicable.
3. Open `chrome://extensions/` in Chrome or `brave://extensions/` in Brave (or other browser).
4. Enable **Developer mode**.
5. Select **Load unpacked**.
6. Select the `RoImproved` directory.
7. Pin the extension and configure its features.
After updating extension files, reload RoImproved from the extensions page and refresh open Roblox tabs (2x).

## Configuration

Open the RoImproved extension popup to access its settings.
Most features can be enabled or disabled independently. Settings are stored using browser extension storage and persist across browser restarts.
Some features require a Roblox account or access to specific Roblox services.

## Optional Open Cloud API Key

Open Cloud integration can help generate thumbnails when normal Roblox thumbnail services cannot provide them.
To configure it:
1. Open the Roblox Creator Dashboard.
2. Create an API key with the required Thumbnails permissions.
3. Copy the key into RoImproved's thumbnail settings.
4. Choose whether to remember the key on the current device or keep it for the current browser session.
The key is sent to Roblox's `apis.roblox.com` service for the thumbnail functionality.
**Never publish your API key or include it in bug reports, screenshots or public repositories.**

## Privacy and permissions

RoImproved aims to not use any of third-party dependencies.

The extension uses the following Chrome permissions:
| Permission | Purpose |
|---|---|
| `storage` | Saves extension settings and optional credentials. |
| `scripting` | Registers and manages feature scripts. |
| `declarativeNetRequestWithHostAccess` | Applies narrowly scoped local script redirects using the already-declared Roblox host permissions. |

The extension requests access to Roblox domains and Roblox asset domains.
RoImproved communicates with Roblox services when a feature needs information such as account details, thumbnails, transactions, badges or game servers.
This does not mean that the extension makes no network requests. Its network activity depends on the enabled features.

## HAR-backed privacy script replacements

The `test2` branch packages all **140 captured JavaScript response bodies** from `xf1op/RobloxJS` (`privacy-speed-test`, capture date 2026-12-20). One additional request had no response body and is intentionally not replaced.

Manifest V3 declarativeNetRequest applies **140 exact URL redirects**. A replacement is loaded only when a Roblox page requests its matching script URL. The extension does not preload or execute the other packaged files. Rules are limited to script requests initiated by Roblox pages and the exact captured hosts and paths.

Of the 140 files, **32 are modified** in the source branch and **108 are byte-identical captured copies**. The unchanged copies are included for complete URL coverage; they are not privacy patches themselves.

The popup setting **Replace Roblox tracking scripts** enables or disables the whole ruleset. Reload open Roblox tabs after changing the setting or updating the extension. Unknown/new bundle hashes and scripts absent from the capture continue loading normally.

This remains a capture-based test snapshot, not a guarantee that every Roblox telemetry path is removed. Some reporting may originate in other bundles, endpoints, or page versions. Test Home, profile, avatar, games, chat, trade, account settings, and creator pages before relying on it.

## Compatibility

- Chromium-based browsers.
- Chrome 111 or newer.
- Manifest V3.
- Designed for the Roblox website.
Some features depend on Roblox's website structure and APIs. Roblox updates may temporarily break functionality.

## Limitations

- Roblox may impose API rate limits (ex. transactions/outfits).
- Some historical transaction records may be unavailable (cap at 10.000).
- Deleted or banned accounts may not have accessible avatar data (api key required).
- Roblox can change its APIs or website layout without notice.

## Security

RoImproved has not undergone a formal independent security audit.
Some development work uses AI assistance. AI-generated code should not be treated as automatically safe or secure.
Users are encouraged to inspect the source code and permissions before installing the extension.

---

RoImproved is an independent individual project. It is not sponsored, endorsed or maintained by Roblox Corporation.
Roblox and its associated trademarks belong to their respective owners.

This readme was mostly made by AI but I'm sure you understand pros and cons! (I was genuinely lazy to do it all.)
