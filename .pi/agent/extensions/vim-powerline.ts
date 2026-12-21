import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

const vim = Symbol.for('pi-vim-editor')
const bridge = Symbol.for('vim-powerline.factory')
const statusKey = 'vim-mode'

type VimEditor = {
  [vim]?: { version: number; status(): { label: string } }
}

export default function vimPowerline(pi: ExtensionAPI) {
  pi.on('session_start', (_event, { mode, ui }) => {
    if (mode !== 'tui') return
    const previous = ui.getEditorComponent()
    if (!previous || bridge in previous) return

    const factory: typeof previous = (...args) => {
      const editor = previous(...args)
      const capability = (editor as VimEditor)[vim]
      if (capability?.version !== 1) return editor

      // Read the final Vim state, including changes made outside handleInput.
      const render = editor.render.bind(editor)
      let lastLabel: string | undefined
      editor.render = (width) => {
        const lines = render(width)
        const { label } = capability.status()
        if (label !== lastLabel) {
          lastLabel = label
          ui.setStatus(statusKey, label)
        }
        return lines
      }
      return editor
    }

    // Preserve Vim's factory marker so it won't attach twice on session changes.
    ui.setEditorComponent(Object.assign(factory, previous, { [bridge]: true }))
  })

  pi.on('session_shutdown', (_event, { mode, ui }) => {
    if (mode === 'tui') ui.setStatus(statusKey, undefined)
  })
}
