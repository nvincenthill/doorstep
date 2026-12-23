import { element } from './dom'

export interface ShareLink {
  readonly label: string
  readonly href: string
}

export interface ShareElements {
  readonly button: HTMLButtonElement
  readonly address: HTMLInputElement
  readonly copy: HTMLButtonElement
  readonly device: HTMLButtonElement
  readonly links: HTMLElement
  readonly status: HTMLElement
}

const SHARE_TITLE = 'Doorstep — SF Bay Area'
const SHARE_TEXT = 'Find where in the Bay Area you can live near the places that you need.'

function withQuery(base: string, query: Readonly<Record<string, string>>): string {
  // Mail and message apps show a "+" as a plus sign, so a space must be %20.
  const pairs = Object.entries(query).map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
  return `${base}?${pairs.join('&')}`
}

export function shareLinks(url: string): ReadonlyArray<ShareLink> {
  const message = `${SHARE_TEXT} ${url}`
  return [
    { label: 'Email', href: withQuery('mailto:', { subject: SHARE_TITLE, body: message }) },
    // iPhones and Android phones both accept "?&" before the body.
    { label: 'Text message', href: `sms:?&body=${encodeURIComponent(message)}` },
    { label: 'WhatsApp', href: withQuery('https://wa.me/', { text: message }) },
    { label: 'Facebook', href: withQuery('https://www.facebook.com/sharer/sharer.php', { u: url }) },
    { label: 'X', href: withQuery('https://x.com/intent/post', { text: SHARE_TEXT, url }) },
    { label: 'Reddit', href: withQuery('https://www.reddit.com/submit', { url, title: SHARE_TITLE }) },
    { label: 'LinkedIn', href: withQuery('https://www.linkedin.com/sharing/share-offsite/', { url }) },
  ]
}

function linkElement({ label, href }: ShareLink): HTMLElement {
  const link = element('a', { className: 'share-link', text: label, attributes: { href, rel: 'noreferrer' } })
  // Email and text messages open an app, so a new tab would stay empty.
  if (href.startsWith('https:')) link.target = '_blank'
  return link
}

export function startShare(ui: ShareElements, currentUrl: () => string): void {
  ui.device.hidden = typeof navigator.share !== 'function'
  // The filters change the URL, so read it each time the dialog opens.
  ui.button.addEventListener('click', () => {
    const url = currentUrl()
    ui.address.value = url
    ui.status.textContent = ''
    ui.links.replaceChildren(...shareLinks(url).map(linkElement))
  })
  ui.copy.addEventListener('click', () => {
    // A browser can refuse the clipboard. Then the person can copy the selected text.
    const fail = (): void => {
      ui.address.select()
      ui.status.textContent = 'The browser did not copy the link. Copy the selected text.'
    }
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(ui.address.value))
      .then(() => {
        ui.status.textContent = 'Link copied'
      })
      .catch(fail)
  })
  ui.device.addEventListener('click', () => {
    navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url: ui.address.value }).catch((error: unknown) => {
      // The person closed the menu, which is not an error.
      if (error instanceof DOMException && error.name === 'AbortError') return
      ui.status.textContent = 'The share menu did not open. Copy the link.'
    })
  })
}
