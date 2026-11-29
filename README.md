# Blackwater Bay

A browser-based pirate adventure with naval combat, exploration, and treasure hunting.

[Play Blackwater Bay](https://guardst7.github.io/blackwater-bay/)

## Publishing

GitHub Pages serves the game at the link above. Push changes to `main` to run
**Deploy Blackwater Bay to GitHub Pages**, or start it manually from the
[Actions page](https://github.com/guardst7/blackwater-bay/actions).

The workflow checks navigation, copies `Blackwater_Bay.html` to the site's
`index.html`, and publishes the game's `assets/` and `config/` directories.
The original `Blackwater_Bay.html` URL also remains available. GitHub Pages
must use **GitHub Actions** as its publishing source in repository settings.

## Checks

With Node.js installed, run:

```sh
node tests/navigation_test_suite.js
node tests/navigation_m1_smoke.js
```

The standard suite reports known gaps separately from failures. See
[the navigation testing guide](tests/NAVIGATION_TESTING.md) for details.

## Project documentation

- [Design](docs/DESIGN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Gameplay configuration](docs/CONFIGURATION.md)
- [Game mechanics](docs/mechanics/GAME_MECHANICS_INDEX.md)
