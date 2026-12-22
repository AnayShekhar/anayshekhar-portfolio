# Anay Shekhar

A static portfolio built around Anay’s collectible cards. Serve the repository as a static site. No build or package installation is required.

## Preview

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://127.0.0.1:8000).

## Interaction

Scroll, swipe a card horizontally, or use the left and right arrow keys to move through the collection. Select a card to inspect it, then select it again to flip between the front and back. Escape, the close button, and the surrounding canvas all dismiss inspection.

Card art is served as responsive WebP in `assets/cards/`. `card.js` handles tilt, press, and foil effects. `deck.js` maps native scroll position to the spring-driven stack. Project descriptions and links live in `index.html`, and their original bookmarks continue to work. The project descriptions are accessible without JavaScript.
