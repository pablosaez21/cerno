/* Just enough of a DOM to click through the pages that public/folio builds as strings: the real markup becomes
 * elements with compound selectors (no combinators), listeners, focus and attributes. Nothing is laid out. */
type Listener = (e: Record<string, unknown>) => void;
const VOID = new Set(["br", "img", "input", "hr", "wbr"]);
const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " ", "&amp;": "&" };
const decode = (s: string) => s.replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, (e) => ENTITIES[e]);
const kebab = (key: string) => "data-" + key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());

export class El {
  static focused: El | null = null;
  attrs: Record<string, string> = {};
  nodes: (El | string)[] = [];
  parent: El | null = null;
  style: Record<string, string> = {};
  scrollTop = 0; clientHeight = 0; offsetHeight = 0; offsetTop = 0;
  onclick: Listener | null = null;
  private listeners: Record<string, Listener[]> = {};
  dataset = new Proxy({} as Record<string, string>, {
    get: (_, key) => this.attrs[kebab(String(key))],
    set: (_, key, value) => { this.attrs[kebab(String(key))] = String(value); return true; },
  });
  classList = {
    contains: (name: string) => this.classes.includes(name),
    add: (name: string) => this.classList.toggle(name, true),
    remove: (name: string) => this.classList.toggle(name, false),
    toggle: (name: string, on = !this.classes.includes(name)) => {
      this.attrs.class = [...this.classes.filter((c) => c !== name), ...(on ? [name] : [])].join(" ");
    },
    replace: (from: string, to: string) => { this.classList.toggle(from, false); this.classList.toggle(to, true); },
  };
  constructor(public tag: string) {}

  private get classes() { return (this.attrs.class || "").split(/\s+/).filter(Boolean); }
  get className() { return this.attrs.class || ""; }
  set className(v: string) { this.attrs.class = v; }
  get hidden() { return "hidden" in this.attrs; }
  set hidden(on: boolean) { if (on) this.attrs.hidden = ""; else delete this.attrs.hidden; }
  get disabled() { return "disabled" in this.attrs; }
  set disabled(on: boolean) { if (on) this.attrs.disabled = ""; else delete this.attrs.disabled; }
  get children() { return this.nodes.filter((n): n is El => n instanceof El); }
  get isConnected(): boolean { return this.tag === "main" || !!this.parent?.isConnected; }
  get textContent(): string { return this.nodes.map((n) => typeof n === "string" ? n : n.textContent).join(""); }
  set textContent(v: string) { this.nodes = [v]; }
  get viewBox() { const [x, , width] = this.attrs.viewbox.split(" ").map(Number); return { baseVal: { x, width } }; }

  set innerHTML(html: string) {
    this.children.forEach((c) => { c.parent = null; });
    this.nodes = [];
    const open: El[] = [this];
    for (const m of html.matchAll(/<(\/?)([a-z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/gi)) {
      const [, closing, tag, attrs, selfClosing, text] = m, at = open[open.length - 1];
      if (text) at.nodes.push(decode(text));
      else if (closing) {
        if (at.tag !== tag.toLowerCase()) throw new Error(`</${tag}> closes <${at.tag}>`);
        open.pop();
      } else {
        const el = new El(tag.toLowerCase());
        for (const [, name, value = ""] of attrs.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) el.attrs[name.toLowerCase()] = decode(value);
        el.parent = at;
        at.nodes.push(el);
        if (!selfClosing && !VOID.has(el.tag)) open.push(el);
      }
    }
    if (open.length > 1) throw new Error(`<${open.pop()!.tag}> is never closed`);
  }

  setAttribute(name: string, value: unknown) { this.attrs[name] = String(value); }
  getAttribute(name: string) { return this.attrs[name] ?? null; }
  removeAttribute(name: string) { delete this.attrs[name]; }
  append(...els: El[]) {
    this.nodes = this.nodes.filter((n) => !els.includes(n as El));
    els.forEach((e) => { e.parent = this; this.nodes.push(e); });
  }
  prepend(el: El) { el.parent = this; this.nodes.unshift(el); }
  remove() { if (this.parent) this.parent.nodes = this.parent.nodes.filter((n) => n !== this); this.parent = null; }
  get parentElement() { return this.parent; }
  get firstChild() { return this.nodes[0] ?? null; }
  get lastChild(): El | string | null { return this.nodes.at(-1) ?? null; }
  matches(selector: string): boolean {
    return selector.split(",").some((one) => {
      const parts = one.trim().match(/^[a-z]+|[.#][\w-]+|\[[\w-]+(?:="[^"]*")?\]/gi) || [];
      if (parts.join("") !== one.trim()) throw new Error("Unsupported selector " + one);
      return parts.every((p) => {
        if (p[0] === ".") return this.classes.includes(p.slice(1));
        if (p[0] === "#") return this.attrs.id === p.slice(1);
        if (p[0] !== "[") return this.tag === p;
        const [, name, value] = p.match(/\[([\w-]+)(?:="([^"]*)")?\]/)!;
        return name in this.attrs && (value === undefined || this.attrs[name] === value);
      });
    });
  }
  querySelectorAll(selector: string): El[] {
    return this.children.flatMap((c) => [...(c.matches(selector) ? [c] : []), ...c.querySelectorAll(selector)]);
  }
  querySelector(selector: string): El | null { return this.querySelectorAll(selector)[0] || null; }
  closest(selector: string): El | null { return this.matches(selector) ? this : this.parent?.closest(selector) || null; }
  addEventListener(type: string, fn: Listener) { (this.listeners[type] ||= []).push(fn); }
  emit(type: string, init: Record<string, unknown> = {}) {
    this.bubble(type, { target: this, preventDefault() {}, ...init });
  }
  private bubble(type: string, e: Record<string, unknown>) {
    if (type === "click") this.onclick?.(e);
    this.listeners[type]?.forEach((fn) => fn(e));
    this.parent?.bubble(type, e);
  }
  click() { if (!this.disabled) this.emit("click"); }
  focus() { El.focused = this; }
  setPointerCapture() {}
  scrollIntoView() {}
  // One unit wide per unit of the drawing, so a pointer position reads as an x of the figure.
  getBoundingClientRect() { return { left: 0, top: 0, bottom: 0, height: 0, width: this.attrs.viewbox ? this.viewBox.baseVal.width : 0 }; }
}
