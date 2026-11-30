// Types for the generated demo logic (demoLogic.js, from the mockup).

export interface DemoProps {
  /** 'tour' starts on the welcome card; the mockup itself starts on 'login'. */
  startMode?: 'login' | 'tour'
  /** false = a signed-in Owner (from Settings); true/undefined = a visitor. */
  guest?: boolean
  /** Exit demo / Back to sign in / Back to Settings. */
  onExit?: () => void
  /** Create an account / Create my farm / Go to my Dashboard. */
  onCreate?: () => void
}

export interface DemoLogicBase {
  props: DemoProps
  state: Record<string, unknown>
  setState(patch: Record<string, unknown> | ((state: Record<string, unknown>) => Record<string, unknown>)): void
  forceUpdate(): void
}

export interface DemoLogic extends DemoLogicBase {
  renderVals(): Record<string, unknown>
}

export function createDemoComponent(
  DCLogic: new (props: DemoProps) => DemoLogicBase,
): new (props: DemoProps) => DemoLogic
