# Blackwater Bay

A browser-based pirate adventure with naval combat, exploration, and treasure hunting.

[Play Blackwater Bay](https://guardst7.github.io/blackwater-bay/)

## Install and play offline

Open the game online. On Android, choose **Install app** in Chrome's menu,
or use the in-game **Install app** button when Chrome offers it. In Safari
on iPhone or iPad, use **Share → Add to Home Screen** and enable **Open as
Web App** if offered.

Open the installed app online once and wait for **Ready to play offline** on
the title screen. The game can then start in airplane mode. It checks for
updates when opened or returned to the foreground while online. The current
voyage can continue until it ends. An update applies at the title or end
screen once the whole new release has downloaded and passed verification.

## Publishing

GitHub Pages serves the game at the link above. Push changes to `main` to run
**Deploy Blackwater Bay to GitHub Pages**, or start it manually from the
[Actions page](https://github.com/guardst7/blackwater-bay/actions).

The workflow checks navigation and builds a static release with
`node build-site.cjs _site "$GITHUB_SHA"`. The release contains the game,
assets, configuration, and a service worker with the release identifier
and the expected contents of each offline file. The original
`Blackwater_Bay.html` URL also remains available. GitHub Pages must use
**GitHub Actions** as its publishing source.

A revert within the installable version of the project builds and updates
like any other deployment. If rolling all the way back to a version before
offline support, existing installations can keep serving their last cached
version. Restore the previous game in the current release setup to deliver
it offline, or clear the site's browser data to remove the old installation.

## Checks

With Node.js installed, run:

```sh
node tests/navigation_test_suite.js
node tests/navigation_m1_smoke.js
```

To test installation and offline launch locally, run
`node build-site.cjs _site`, then `python -m http.server 8000 --directory _site`.
Open [localhost:8000](http://localhost:8000/) and wait until the game is ready
offline. Opening the HTML directly still runs the game if its assets are
present. Installation and service worker updates require HTTPS or localhost.

The standard suite reports known gaps separately from failures. See
[the navigation testing guide](tests/NAVIGATION_TESTING.md) for details.

## Project documentation

- [Design](docs/DESIGN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Gameplay configuration](docs/CONFIGURATION.md)
- [Game mechanics](docs/mechanics/GAME_MECHANICS_INDEX.md)
