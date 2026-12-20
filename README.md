# Anay Shekhar

A static personal website built with HTML, CSS, WebGL, and Canvas 2D. About, Projects, and Contact are arranged in a continuous scroll, with direct links to each project.

## Preview

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://127.0.0.1:8000). Serve the repository as a static site. No build or package installation is required.

## Interaction

Scroll through the site and click a project to read more. Escape returns an open project to the index. The biography, project descriptions, awards, and links are rendered in HTML and are accessible with JavaScript disabled.

`script.js` tracks the visible section and text bounds during native desktop scrolling. `grain-field.js` renders flowing monochrome grain with pointer trails and click dispersal, with a Canvas 2D fallback in `pixel-field.js`. Mobile loads the text and project navigation without the artwork modules. The desktop renderers pause in background tabs and skip animated motion when reduced motion or Save-Data is enabled.
