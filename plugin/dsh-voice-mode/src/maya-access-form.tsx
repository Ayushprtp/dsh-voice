/**
 * Maya patch E1 / E5: settings-card widgets for access from phones.
 *
 * - SecureContextBanner (E1): shown only when the page is plain HTTP on a non-local address, i.e. when the
 *   browser has already blocked the microphone. On localhost / HTTPS it renders nothing (upstream UI unchanged).
 */
import * as React from 'react'
import { t as tr } from './i18n.ts'
import { micContextProblem, readPageEnv } from './mobile.ts'

const warnColor = 'var(--dsw-alias-state-warning-primary, #b26a00)'

export function SecureContextBanner({ env }: { env?: ReturnType<typeof readPageEnv> } = {}): React.ReactElement | null {
  const problem = micContextProblem(env ?? readPageEnv())
  if (problem === null) return null
  return (
    <div
      role="alert"
      data-dshvm="https-warning"
      style={{
        border: `1px solid ${warnColor}`,
        borderRadius: 8,
        padding: '8px 10px',
        margin: '4px 0 8px',
        fontSize: 12,
        lineHeight: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}
    >
      <strong style={{ color: warnColor }}>{tr('httpsWarnTitle')}</strong>
      <span>{tr('httpsWarnBody')}</span>
    </div>
  )
}
