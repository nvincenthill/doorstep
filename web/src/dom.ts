interface ElementOptions {
  readonly className?: string
  readonly text?: string
  readonly attributes?: Readonly<Record<string, string>>
}

export function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  options: ElementOptions = {},
  children: ReadonlyArray<Node> = [],
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag)
  if (options.className !== undefined) node.className = options.className
  // textContent, never innerHTML: place names come from open data.
  if (options.text !== undefined) node.textContent = options.text
  Object.entries(options.attributes ?? {}).forEach(([name, value]) => node.setAttribute(name, value))
  node.append(...children)
  return node
}

export function requireElement<T extends HTMLElement>(id: string, type: new () => T): T {
  const node = document.getElementById(id)
  if (!(node instanceof type)) {
    throw new Error(`Missing element #${id}`)
  }
  return node
}
