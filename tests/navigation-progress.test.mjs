import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const loadingSource = readFileSync(new URL("../src/components/ui/LoadingBar.jsx", import.meta.url), "utf8");
const linkSource = readFileSync(new URL("../src/components/CLink.jsx", import.meta.url), "utf8");

function click({ download = false, target = "", ...overrides } = {}) {
  const anchor = {
    target,
    hasAttribute: (name) => name === "download" && download,
    getAttribute: () => "/catalogue/telecharger",
  };
  return { button: 0, target: { closest: () => anchor }, currentTarget: anchor, ...overrides };
}

function setup(kind, onClick) {
  let starts = 0;
  const sandbox = {
    NProgress: { start: () => starts++ },
    URL,
    window: { location: { href: "https://www.intercocina.com/catalogue" } },
    pathname: "/catalogue",
    searchParams: "",
    href: "/catalogue/telecharger",
    currentUrl: "/catalogue",
    onClick,
    useCallback: (callback) => callback,
  };
  const source = kind === "global"
    ? loadingSource.slice(loadingSource.indexOf("const handleAnchorClick ="), loadingSource.indexOf('document.addEventListener("click"')) + "handleAnchorClick;"
    : linkSource.slice(linkSource.indexOf("const handleClick ="), linkSource.indexOf("  return (", linkSource.indexOf("const handleClick ="))) + "handleClick;";
  return { handle: vm.runInNewContext(source, sandbox), starts: () => starts };
}

for (const kind of ["global", "custom link"]) {
  test(`${kind}: downloads, including empty download attributes, never start navigation progress`, () => {
    const progress = setup(kind);
    progress.handle(click({ download: true }));
    assert.equal(progress.starts(), 0);
  });

  test(`${kind}: regular navigation starts progress, new-tab and modified clicks do not`, () => {
    for (const options of [{ target: "_blank" }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
      const progress = setup(kind);
      progress.handle(click(options));
      assert.equal(progress.starts(), 0);
    }
    const progress = setup(kind);
    progress.handle(click());
    assert.equal(progress.starts(), 1);
  });
}

test("custom link: download click handlers still run and cancelled clicks do not start progress", () => {
  let clicks = 0;
  const progress = setup("custom link", (event) => { clicks++; event.defaultPrevented = true; });
  progress.handle(click({ download: true }));
  progress.handle(click());
  assert.equal(clicks, 2);
  assert.equal(progress.starts(), 0);
});

test("global: same-page anchors do not start progress", () => {
  const progress = setup("global");
  const event = click();
  event.currentTarget.getAttribute = () => "/catalogue#download";
  progress.handle(event);
  assert.equal(progress.starts(), 0);
});
