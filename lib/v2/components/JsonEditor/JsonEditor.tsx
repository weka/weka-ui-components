import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { startCompletion } from '@codemirror/autocomplete'
import {
  Compartment,
  EditorState,
  type Extension,
  Transaction
} from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import clsx from 'clsx'

import {
  DOM_EVENTS,
  EMPTY_ARRAY,
  EMPTY_STRING,
  KEYBOARD_KEYS
} from '#v2/utils/consts'

import { JsonEditorCopyButton } from './JsonEditorCopyButton'
import {
  buildLayoutExtensions,
  buildStaticExtensions,
  decorationsPlugin,
  VALUE_SYNC
} from './jsonEditorSetup'
import {
  JSON_EDITOR_LANGUAGES,
  type JsonEditorCompletionSource,
  type JsonEditorCursorContext,
  type JsonEditorDecoration,
  type JsonEditorHandle,
  type JsonEditorLanguage,
  type JsonEditorValidationError
} from './types'

import styles from './jsonEditor.module.scss'

const DEFAULT_FONT_SIZE_PX = 14

/**
 * Caps the texts kept while waiting for the parent to pass them back as `value`,
 * so a parent that never passes them back does not grow the list forever. A
 * parent further behind than this loses the newest typing, as before the list.
 */
const MAX_UNCONFIRMED_REPORTS = 100

export interface JsonEditorProps {
  value: string
  onChange?: (value: string) => void
  onValidate?: (errors: JsonEditorValidationError[]) => void
  readOnly?: boolean
  allowCopy?: boolean
  placeholder?: string
  minHeight?: number | string
  maxHeight?: number | string
  fontSize?: number
  showLineNumbers?: boolean
  completionSource?: JsonEditorCompletionSource
  decorations?: readonly JsonEditorDecoration[]
  onCursorActivity?: (context: JsonEditorCursorContext) => void
  autoFocus?: boolean
  extraClass?: string
  dataTestId?: string
  /** Read once, when the editor mounts. Defaults to `json`. */
  language?: JsonEditorLanguage
  /**
   * The most characters the user can type, paste or insert. A longer `value`
   * prop still loads whole. Read once, when the editor mounts.
   */
  maxLength?: number
  /**
   * Keeps the text on one line: Enter does nothing and pasted line breaks
   * become spaces. Read once, when the editor mounts.
   */
  singleLine?: boolean
}

/**
 * An Escape the editor already used, such as closing its completion list, must
 * not also reach a surrounding dialog and close it.
 */
function keepHandledEscapeInside(event: KeyboardEvent) {
  if (event.key === KEYBOARD_KEYS.ESCAPE && event.defaultPrevented) {
    event.stopPropagation()
  }
}

/** Read-only viewers block edits and drop `contenteditable` while staying selectable. */
function readOnlyExtension(readOnly: boolean): Extension {
  return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]
}

export const JsonEditor = forwardRef<
  JsonEditorHandle,
  Readonly<JsonEditorProps>
>(function JsonEditor(
  {
    value,
    onChange,
    onValidate,
    readOnly = false,
    allowCopy = false,
    placeholder = EMPTY_STRING,
    minHeight,
    maxHeight,
    fontSize = DEFAULT_FONT_SIZE_PX,
    showLineNumbers = true,
    completionSource,
    decorations = EMPTY_ARRAY,
    onCursorActivity,
    autoFocus = false,
    extraClass = EMPTY_STRING,
    dataTestId,
    language = JSON_EDITOR_LANGUAGES.JSON,
    maxLength,
    singleLine = false
  },
  ref
) {
  const parentRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)

  const onChangeRef = useRef(onChange)
  const onValidateRef = useRef(onValidate)
  const completionSourceRef = useRef(completionSource)
  const cursorHandlerRef = useRef(onCursorActivity)
  onChangeRef.current = onChange
  onValidateRef.current = onValidate
  completionSourceRef.current = completionSource
  cursorHandlerRef.current = onCursorActivity

  /**
   * Texts reported through `onChange` that have not come back as `value` yet.
   * A parent that renders slower than keys arrive passes these back after the
   * editor has moved on, and loading one would drop the keys typed since.
   */
  const unconfirmedReportsRef = useRef<string[]>([])

  const readOnlyCompartment = useRef(new Compartment())
  const decorationsCompartment = useRef(new Compartment())
  const layoutCompartment = useRef(new Compartment())

  useEffect(() => {
    const parent = parentRef.current
    if (!parent) {
      return undefined
    }
    const staticExtensions = buildStaticExtensions({
      language,
      maxLength,
      singleLine,
      getCompletionSource: () => completionSourceRef.current,
      getCursorHandler: () => cursorHandlerRef.current,
      getOnValidate: () => onValidateRef.current
    })
    const extensions: Extension[] = [
      ...staticExtensions,
      layoutCompartment.current.of(
        buildLayoutExtensions({
          fontSizePx: fontSize,
          showLineNumbers,
          placeholder,
          minHeight,
          maxHeight
        })
      ),
      readOnlyCompartment.current.of(readOnlyExtension(readOnly)),
      decorationsCompartment.current.of(decorationsPlugin(decorations)),
      EditorView.updateListener.of((update) => {
        if (!update.docChanged) {
          return
        }
        const isValueSync = update.transactions.some((transaction) =>
          transaction.annotation(VALUE_SYNC)
        )
        if (isValueSync) {
          return
        }
        const onChangeHandler = onChangeRef.current
        if (!onChangeHandler) {
          return
        }
        const text = update.state.doc.toString()
        unconfirmedReportsRef.current = [
          ...unconfirmedReportsRef.current,
          text
        ].slice(-MAX_UNCONFIRMED_REPORTS)
        onChangeHandler(text)
      })
    ]
    const view = new EditorView({
      parent,
      state: EditorState.create({ doc: value, extensions })
    })
    viewRef.current = view
    view.dom.addEventListener(DOM_EVENTS.KEYDOWN, keepHandledEscapeInside)
    if (autoFocus && !readOnly) {
      view.focus()
    }
    return () => {
      view.dom.removeEventListener(DOM_EVENTS.KEYDOWN, keepHandledEscapeInside)
      view.destroy()
      viewRef.current = null
    }
    // Built once; prop changes are applied through compartments/effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: readOnlyCompartment.current.reconfigure(
        readOnlyExtension(readOnly)
      )
    })
  }, [readOnly])

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: decorationsCompartment.current.reconfigure(
        decorationsPlugin(decorations)
      )
    })
  }, [decorations])

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: layoutCompartment.current.reconfigure(
        buildLayoutExtensions({
          fontSizePx: fontSize,
          showLineNumbers,
          placeholder,
          minHeight,
          maxHeight
        })
      )
    })
  }, [fontSize, showLineNumbers, placeholder, minHeight, maxHeight])

  useEffect(() => {
    const view = viewRef.current
    if (!view) {
      return
    }
    const current = view.state.doc.toString()
    const reports = unconfirmedReportsRef.current
    // The parent renders its latest state, so once it holds the editor's text no
    // older report can still arrive, even one equal to a later `value`.
    const reportIndex = current === value ? -1 : reports.indexOf(value)
    if (reportIndex !== -1) {
      unconfirmedReportsRef.current = reports.slice(reportIndex + 1)
      return
    }
    unconfirmedReportsRef.current = []
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        annotations: [VALUE_SYNC.of(true), Transaction.addToHistory.of(false)]
      })
    }
  }, [value])

  useImperativeHandle(
    ref,
    () => ({
      focus: () => viewRef.current?.focus(),
      insert: (text, options) => {
        const view = viewRef.current
        if (!view) {
          return
        }
        const { from, to } = view.state.selection.main
        const caret = from + text.length - (options?.cursorOffsetFromEnd ?? 0)
        const { select } = options ?? {}
        view.dispatch({
          changes: { from, to, insert: text },
          selection: select
            ? { anchor: from + select.from, head: from + select.to }
            : { anchor: caret }
        })
        view.focus()
      },
      getSelection: () => {
        const view = viewRef.current
        if (!view) {
          return { text: EMPTY_STRING, atLineStart: true, atLineEnd: true }
        }
        const { state } = view
        const { from, to } = state.selection.main
        const endLine = state.doc.lineAt(to)
        return {
          text: state.sliceDoc(from, to),
          atLineStart: state.doc.lineAt(from).from === from,
          // A selection that takes in a line break (triple-click, Shift+Down) ends at the
          // start of the next line, but it still ends the line before.
          atLineEnd: endLine.to === to || (to > from && endLine.from === to)
        }
      },
      startCompletion: () => {
        const view = viewRef.current
        if (view) {
          startCompletion(view)
        }
      }
    }),
    []
  )

  return (
    <div
      className={clsx(styles.jsonEditor, extraClass)}
      data-testid={dataTestId}
    >
      <div
        ref={parentRef}
        className={styles.editorHost}
      />
      {allowCopy ? (
        <JsonEditorCopyButton
          getText={() => viewRef.current?.state.doc.toString() ?? value}
        />
      ) : null}
    </div>
  )
})
