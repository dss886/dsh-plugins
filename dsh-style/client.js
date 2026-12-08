// dss886-dsh-style — client half.
//
// The whole plugin is one document-level stylesheet with two trims:
//
//   1. HOVER FADE  a 0.15s ease transition on the background of every
//      hoverable element, so a hover that recolors a button, trigger, row or
//      tab fades instead of snapping.
//   2. WIDTH LOCK  the main Conversation's two drag strips are hidden and the
//      transcript keeps DSH's default content width, even when an earlier drag
//      left a preference in localStorage.
//
// ── Editing the look ────────────────────────────────────────────────────────
// Constants below drive everything:
//
//   TARGETS                which elements are treated as hoverable. Kept to
//                          semantics that survive CSS-module hashing — element
//                          names, roles and ARIA states. Hashed class names
//                          (the client build emits `[hash]_[local]`) are
//                          deliberately NOT matched, because a class-name
//                          pattern breaks on the next restyle.
//   TRANSITION             the declaration itself. v1 asks for
//                          `background 0.15s ease`.
//
// The width lock deliberately hardcodes no pixel width: it resets the
// preference to `initial` (the guaranteed-invalid value of a custom property),
// so DSH's own `var(..., clamp(...))` fallback computes whatever the running
// version considers its default.
//
// TRACE_LABEL stamps `<html data-dss886-dsh-style="…">` and `window.__DSS886_DSH_STYLE__` so a
// running page can be asked what it installed without opening devtools.
//
// Everything is installed through `ctx.effect`, so disabling the plugin row
// removes the stylesheet and the marker: this plugin has no state that outlives
// its mount.

/** Owner of the installed stylesheet; also the diagnostic key on `window`. */
const TRACE_LABEL = 'dss886-dsh-style'

/**
 * Elements whose hover recolors their background: buttons and button-shaped
 * controls, list rows (`tr`, ARIA rows), menu/picker/listbox entries, tabs,
 * tree items, and anything advertising a popup. `:disabled` elements never
 * hover-tint, and `[tabindex='-1']` is excluded because programmatic focus
 * targets are not pointer-interactive.
 */
const TARGETS = [
  'button',
  'summary',
  '[role=button]',
  '[role=menuitem]',
  '[role=menuitemradio]',
  '[role=menuitemcheckbox]',
  '[role=option]',
  '[role=tab]',
  '[role=treeitem]',
  '[role=row]',
  '[role=gridcell]',
  '[role=switch]',
  '[aria-haspopup]',
  '[tabindex]:not([tabindex="-1"])',
]

/** The v1 requirement: background transitions at 0.15s ease. */
const TRANSITION = 'background 0.15s ease'

/**
 * The Conversation wrapper published by `dsh-client-ui-conversation` for both
 * main and embedded occurrences. It owns the `--dsh-chat-content-width` axis
 * the transcript, composer, and dock cards all read.
 */
const CONTENT_SELECTOR = '[data-conversation-content]'

/** The two pointer-captured drag strips rendered by ConversationWidthControls. */
const WIDTH_HANDLE_SELECTOR = '[data-width-handle]'

/**
 * An empty `transition` cannot undo an `!important` one, so reduced motion is
 * honoured by collapsing the duration instead of removing the declaration —
 * which also keeps this plugin's timing authoritative over component rules that
 * already declare a longer background transition of their own.
 */
const REDUCED_MOTION_TRANSITION = 'background 0.001ms'

function stylesheet(mark) {
  const interactive = TARGETS.join(',')
  // `:where()` keeps the whole guard at zero specificity; the `!important` on
  // the declaration is what makes one rule win over per-component transition
  // shorthands (a module rule like `.primary:hover` resets `transition`, so a
  // non-important rule would only apply where nothing else set one).
  return `
/* ${mark} — hover background fade (${TRANSITION}) */
:where(${interactive}):not(:disabled):not([disabled]) {
  transition: ${TRANSITION} !important;
}

@media (prefers-reduced-motion: reduce) {
  :where(${interactive}):not(:disabled):not([disabled]) {
    transition: ${REDUCED_MOTION_TRANSITION} !important;
  }
}

/* ${mark} — fixed conversation width (DSH default, drag handles removed).
   display: none removes the strip, its col-resize cursor, and the hover /
   drag glow in every phase; the component's drag code keeps running on an
   element with no box, which no pointer can reach. */
${WIDTH_HANDLE_SELECTOR} {
  display: none !important;
}

/* Reset the persisted preference to the guaranteed-invalid initial value of a
   custom property. DSH's own var(--dsh-chat-user-width, clamp(…)) fallback
   then computes the running version's default — no formula, minimum, or cap
   is copied here, so this survives a DSH upgrade that retunes the default.
   DSH 0.2.2 writes the preference inline on this element's parent, so the
   declaration already wins over the inherited value; DSH 0.2.3 writes it
   inline on this element itself, where !important is what wins. Embedded
   occurrences set --dsh-chat-content-width themselves anyway. The preference
   writing stays untouched: disabling this plugin restores the dragged width. */
${CONTENT_SELECTOR} {
  --dsh-chat-user-width: initial !important;
}
`.trimStart()
}

window.__ModuleLoader__.load({
  id: '@dss886/dsh-style',
  factory() {
    const SOURCE = stylesheet(TRACE_LABEL)

    /**
     * Install the stylesheet on `<head>` and attach the diagnostic surface.
     * @returns the teardown for both, so a disabled row leaves no trace.
     */
    function install() {
      const style = document.createElement('style')
      style.id = TRACE_LABEL
      style.setAttribute('data-dss886-dsh-style', TRACE_LABEL)
      style.textContent = SOURCE
      document.head.appendChild(style)

      const root = document.documentElement
      root.setAttribute('data-dss886-dsh-style', TRACE_LABEL)

      const diagnostics = {
        styleId: TRACE_LABEL,
        transition: TRANSITION,
        styleElement: style,
        isActive() {
          return style.isConnected
        },
        /** How many elements the browser is currently transitioning. */
        countTargets() {
          try {
            return document.querySelectorAll(TARGETS.join(',')).length
          } catch {
            return -1
          }
        },
        /** The declaration the browser resolved for one element. */
        read(element) {
          const target = element ?? document.querySelector(TARGETS.join(','))
          return target === null ? null : getComputedStyle(target).transition
        },
        /** The content-column width in px the browser resolved for the first Conversation body. */
        readContentWidth() {
          const content = document.querySelector(CONTENT_SELECTOR)
          if (content === null) return null
          // A custom property's computed value may stay an unevaluated
          // clamp(); a hidden probe with that width makes the browser resolve
          // it against the live column measurement. absolute + hidden keeps
          // the measurement out of flow and out of sight.
          const probe = document.createElement('div')
          probe.style.cssText =
            'position:absolute;visibility:hidden;pointer-events:none;width:var(--dsh-chat-content-width)'
          try {
            content.appendChild(probe)
            return probe.getBoundingClientRect().width
          } finally {
            probe.remove()
          }
        },
        /** Drag strips with a layout box; expect 0 in the active phase while locked. */
        countVisibleWidthHandles() {
          let count = 0
          for (const handle of document.querySelectorAll(WIDTH_HANDLE_SELECTOR)) {
            if (handle.getClientRects().length > 0) count += 1
          }
          return count
        },
      }
      window.__DSS886_DSH_STYLE__ = diagnostics

      return function uninstall() {
        style.remove()
        root.removeAttribute('data-dss886-dsh-style')
        if (window.__DSS886_DSH_STYLE__ === diagnostics) delete window.__DSS886_DSH_STYLE__
      }
    }

    return {
      apply(ctx) {
        // The loader runs this half after the document body exists; a half that
        // somehow mounts earlier waits one event rather than throwing.
        if (document.head === null) {
          ctx.effect(() => {
            const run = () => {
              dispose = install()
            }
            let dispose = null
            document.addEventListener('DOMContentLoaded', run, { once: true })
            return () => {
              document.removeEventListener('DOMContentLoaded', run)
              if (dispose !== null) dispose()
            }
          }, TRACE_LABEL + ': deferred install')
          return
        }
        ctx.effect(install, TRACE_LABEL + ': hover transition + width lock')
      },
    }
  },
})
