/**
 * Building DOM by hand: chat sites enforce Trusted Types (Gemini does), so Pen Name never writes
 * HTML as a string. Every element it shows is made here, its text set as text.
 */

/** Attributes and listeners for a new element. */
export interface ElementOptions {
  readonly className?: string;
  readonly text?: string;
  readonly attributes?: Readonly<Record<string, string>>;
  readonly onClick?: (event: MouseEvent) => void;
}

/** Make an element with its class, text, attributes and click listener, and its children. */
export function makeElement<TagName extends keyof HTMLElementTagNameMap>(
  document: Document,
  tagName: TagName,
  options: ElementOptions = {},
  children: ReadonlyArray<Node | string> = [],
): HTMLElementTagNameMap[TagName] {
  const element = document.createElement(tagName);
  if (options.className) {
    element.className = options.className;
  }
  if (options.text !== undefined) {
    element.textContent = options.text;
  }
  for (const [name, value] of Object.entries(options.attributes ?? {})) {
    element.setAttribute(name, value);
  }
  if (options.onClick) {
    // As the plain kind: one listener type for every tag's.
    const target: HTMLElement = element;
    target.addEventListener("click", options.onClick);
    // A press inside the panel must not take focus from the chat's box, whose caret is where the
    // text goes.
    target.addEventListener("mousedown", (event) => event.preventDefault());
  }
  for (const child of children) {
    element.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return element;
}

/** The family's icon, drawn small: the teal tile, the white nib, the bright bar. */
export function makeIcon(document: Document, sizePixels: number): SVGSVGElement {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("viewBox", "16 16 96 96");
  svg.setAttribute("width", String(sizePixels));
  svg.setAttribute("height", String(sizePixels));
  svg.setAttribute("aria-hidden", "true");
  const shapes: Array<[string, Record<string, string>]> = [
    ["rect", { x: "16", y: "16", width: "96", height: "96", rx: "22", fill: "#0f6273" }],
    ["path", { d: "M64 84 L43 54 Q42 42 54 34 L56 26 H72 L74 34 Q86 42 85 54 Z", fill: "#ffffff" }],
    ["circle", { cx: "64", cy: "54", r: "5", fill: "#0f6273" }],
    ["rect", { x: "36", y: "90", width: "56", height: "9", rx: "4.5", fill: "#86d0db" }],
  ];
  for (const [tagName, attributes] of shapes) {
    const shape = document.createElementNS(namespace, tagName);
    for (const [name, value] of Object.entries(attributes)) {
      shape.setAttribute(name, value);
    }
    svg.append(shape);
  }
  return svg;
}
