import { createElement, useEffect, useState, type CSSProperties, type ReactNode } from 'react'

// Shows the demo mockup's own markup (demoMarkup.html) as React, so the demo
// is the mockup itself, not a copy of it. The markup uses a small template
// language: {{path}} values, <sc-if value="{{x}}">, <sc-for list="{{xs}}"
// as="x">, onClick="{{fn}}", and <helmet><style> for its CSS.

type Hole = { path: string }
type Part = string | Hole
type TNode =
  | { k: 'text'; parts: Part[] }
  | { k: 'el'; tag: string; attrs: [string, string | Hole][]; kids: TNode[] }
  | { k: 'if'; value: Hole | string; kids: TNode[] }
  | { k: 'for'; list: Hole | string; as: string; kids: TNode[] }

export interface DcTemplate {
  /** CSS from <helmet><style>. */
  css: string
  nodes: TNode[]
}

const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g
const WHOLE = /^\{\{\s*([^}]+?)\s*\}\}$/

function parts(text: string): Part[] {
  const out: Part[] = []
  let last = 0
  for (const m of text.matchAll(HOLE)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push({ path: m[1] })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

function valueOf(raw: string): Hole | string {
  const m = raw.match(WHOLE)
  return m ? { path: m[1] } : raw
}

// HTML attribute names → React prop names.
function propName(name: string): string | null {
  if (name.startsWith('hint-')) return null
  if (name === 'class') return 'className'
  if (name === 'for') return 'htmlFor'
  if (name === 'onclick') return 'onClick'
  if (name.startsWith('data-') || name.startsWith('aria-')) return name
  return name.replace(/[-:]([a-z])/g, (_, c: string) => c.toUpperCase())
}

function walk(node: Node, css: string[]): TNode[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? ''
    return text ? [{ k: 'text', parts: parts(text) }] : []
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return []
  const el = node as Element
  const tag = el.localName
  const kids = () => Array.from(el.childNodes).flatMap((c) => walk(c, css))
  if (tag === 'helmet') {
    el.querySelectorAll('style').forEach((s) => css.push(s.textContent ?? ''))
    return []
  }
  if (tag === 'sc-if') return [{ k: 'if', value: valueOf(el.getAttribute('value') ?? ''), kids: kids() }]
  if (tag === 'sc-for') {
    return [{ k: 'for', list: valueOf(el.getAttribute('list') ?? ''), as: el.getAttribute('as') ?? 'item', kids: kids() }]
  }
  const attrs: [string, string | Hole][] = []
  for (const a of Array.from(el.attributes)) {
    const name = propName(a.name)
    if (name) attrs.push([name, valueOf(a.value)])
  }
  return [{ k: 'el', tag, attrs, kids: kids() }]
}

/** Reads the markup once (in the browser). */
export function parseDcTemplate(markup: string): DcTemplate {
  const holder = document.createElement('template')
  holder.innerHTML = markup
  const css: string[] = []
  const nodes = Array.from(holder.content.childNodes).flatMap((c) => walk(c, css))
  return { css: css.join('\n'), nodes }
}

type Scope = Record<string, unknown>

function lookup(path: string, scopes: Scope[]): unknown {
  if (path === 'true') return true
  if (path === 'false') return false
  if (path === 'null') return null
  if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path)
  const [head, ...rest] = path.split('.')
  const scope = scopes.find((s) => s && head in s)
  let value: unknown = scope ? scope[head] : undefined
  for (const key of rest) value = value == null ? undefined : (value as Scope)[key]
  return value
}

const resolve = (v: Hole | string, scopes: Scope[]) => (typeof v === 'string' ? v : lookup(v.path, scopes))

const styleCache = new Map<string, CSSProperties>()
function styleObject(text: string): CSSProperties {
  const hit = styleCache.get(text)
  if (hit) return hit
  const out: Record<string, string> = {}
  for (const decl of text.split(';')) {
    const i = decl.indexOf(':')
    if (i < 0) continue
    const prop = decl.slice(0, i).trim()
    const value = decl.slice(i + 1).trim()
    if (!prop || !value) continue
    const key = prop.startsWith('--') ? prop : prop.replace(/^-(webkit|moz|ms)-/, (_, v: string) => v[0].toUpperCase() + v.slice(1) + '-').replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
    out[key] = value
  }
  styleCache.set(text, out as CSSProperties)
  return out as CSSProperties
}

// The button the helper card points at glows; mark it so the demo can
// scroll it into view.
const isLit = (style: string) => style.includes('animation: glow') || style.includes('0 0 0 4px #10B981')

function styleTextOf(attrs: [string, string | Hole][], scopes: Scope[]): string {
  const raw = attrs.find(([name]) => name === 'style')?.[1]
  const value = raw === undefined ? '' : resolve(raw, scopes)
  return typeof value === 'string' ? value : ''
}

function renderNodes(nodes: TNode[], scopes: Scope[], key: string): ReactNode[] {
  const out: ReactNode[] = []
  nodes.forEach((n, i) => {
    const k = key + '.' + i
    if (n.k === 'text') {
      out.push(n.parts.map((p) => (typeof p === 'string' ? p : String(lookup(p.path, scopes) ?? ''))).join(''))
    } else if (n.k === 'if') {
      if (resolve(n.value, scopes)) out.push(...renderNodes(n.kids, scopes, k))
    } else if (n.k === 'for') {
      const list = resolve(n.list, scopes)
      if (Array.isArray(list)) {
        list.forEach((item, j) => out.push(...renderNodes(n.kids, [{ [n.as]: item, $index: j }, ...scopes], k + ':' + j)))
      }
    } else {
      const props: Record<string, unknown> = { key: k }
      for (const [name, raw] of n.attrs) {
        const value = resolve(raw, scopes)
        if (name === 'style') {
          const text = typeof value === 'string' ? value : ''
          props.style = styleObject(text)
          if (isLit(text)) props['data-lit'] = ''
        } else if (name === 'onClick') {
          if (typeof value === 'function') props.onClick = value
        } else if (value !== undefined && value !== null && value !== false) {
          props[name] = value
        }
      }
      const styleText = typeof props.style === 'object' ? styleTextOf(n.attrs, scopes) : ''
      if (SCROLLS.test(styleText) && !/overflow-x:\s*auto/.test(styleText)) {
        out.push(createElement(ScrollBox, { key: k, tag: n.tag, props, kids: renderNodes(n.kids, scopes, k), styleText }))
      } else {
        out.push(createElement(n.tag, props, ...renderNodes(n.kids, scopes, k)))
      }
    }
  })
  return out
}

// A part that scrolls up and down shows "See more" at its bottom while more
// is hidden below (some hide their scrollbar). Click it to scroll down.
const SCROLLS = /overflow(-y)?:\s*(auto|scroll)/
const FLEX_GAP = /(?:^|;)\s*(?:row-)?gap:\s*(\d+)px/

function ScrollBox({ tag, props, kids, styleText }: { tag: string; props: Record<string, unknown>; kids: ReactNode[]; styleText: string }) {
  const [box, setBox] = useState<HTMLElement | null>(null)
  const [more, setMore] = useState(false)
  // Measured again whenever its content or size changes, and on scroll.
  useEffect(() => {
    if (!box) return
    const check = () => setMore(box.scrollHeight - box.clientHeight - box.scrollTop > 12)
    check()
    box.addEventListener('scroll', check, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check)
    observer?.observe(box)
    if (box.firstElementChild) observer?.observe(box.firstElementChild)
    return () => {
      box.removeEventListener('scroll', check)
      observer?.disconnect()
    }
  }, [box, kids])
  const gap = Number(styleText.match(FLEX_GAP)?.[1] ?? 0)
  const hint = createElement(
    'div',
    {
      key: 'see-more',
      'aria-hidden': !more,
      style: { position: 'sticky', bottom: 0, height: 0, marginTop: -gap, zIndex: 5, pointerEvents: 'none' } as CSSProperties,
    },
    createElement(
      'button',
      {
        type: 'button',
        tabIndex: more ? 0 : -1,
        onClick: () => box?.scrollBy({ top: Math.max(120, box.clientHeight * 0.7), behavior: 'smooth' }),
        style: {
          position: 'absolute', left: '50%', bottom: 12, transform: `translateX(-50%) translateY(${more ? 0 : 6}px)`,
          opacity: more ? 1 : 0, pointerEvents: more ? 'auto' : 'none', transition: 'opacity .2s ease, transform .2s ease',
          display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px 6px 14px', borderRadius: 999,
          border: '1px solid #A7F3D0', background: '#FFFFFF', color: '#047857', font: '600 12px Inter, system-ui, sans-serif',
          whiteSpace: 'nowrap', cursor: 'pointer', boxShadow: '0 6px 16px -6px rgba(0,0,0,0.3)',
        } as CSSProperties,
      },
      'See more',
      createElement('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, createElement('path', { d: 'm6 9 6 6 6-6' })),
    ),
  )
  return createElement(tag, { ...props, ref: setBox }, ...kids, hint)
}

/** Draws the template with the values from the logic's renderVals(). */
export function renderDcTemplate(template: DcTemplate, values: Scope): ReactNode[] {
  return renderNodes(template.nodes, [values], 'r')
}
