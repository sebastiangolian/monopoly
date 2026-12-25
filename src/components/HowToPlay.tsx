import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { getDictionary } from '../i18n'
import type { HouseRule } from '../game/houseRules'
import { DEFAULT_EDITION_ID } from '../editions'
import { describeHouseRule, houseRuleTexts } from '../i18n/houseRules'
import { howToPlay, type HowToPlayTopic } from '../i18n/howToPlay'
import type { Language } from '../i18n/types'
import BuildingIcon from './BuildingIcon'
import { SpaceArt } from './SpaceArt'
import TabIcon from './TabIcon'
import { isShown } from './isShown'

const FIGURES: Readonly<Record<HowToPlayTopic, ReactNode>> = {
  turn: <SpaceArt name="go" />,
  buy: <TabIcon name="properties" />,
  build: <BuildingIcon kind="house" />,
  board: <TabIcon name="game" />,
  trade: <TabIcon name="trade" />,
  debt: <SpaceArt name="coins" />,
  jail: <SpaceArt name="jail" />,
}

/** A button that opens a short help: what to do in a turn and what can be tapped. */
export default function HowToPlay({ language, editionId = DEFAULT_EDITION_ID, houseRules = [] }: { language: Language; editionId?: string; houseRules?: readonly HouseRule[] }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const help = howToPlay[language]
  const close = () => {
    setOpen(false)
    // Inside the closed Settings menu the button is hidden; the menu's own button is the way back.
    const back = button.current && isShown(button.current) ? button.current : button.current?.closest('.header__settings')?.querySelector<HTMLElement>('.header__settings-button')
    back?.focus()
  }
  return (
    <>
      <button ref={button} type="button" className="how-to-play__open" aria-haspopup="dialog" data-closes-menu onClick={() => setOpen(true)}>{help.open}</button>
      {open && createPortal(
        <dialog ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal() }} className="how-to-play" aria-labelledby="how-to-play-title" onClose={close}
          onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
          <header className="how-to-play__header">
            <h2 id="how-to-play-title">{help.title}</h2>
            <button type="button" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>{getDictionary(language).common.close}</button>
          </header>
          <p className="how-to-play__goal">{help.goal}</p>
          {houseRules.length > 0 && (
            <section className="how-to-play__house-rules" aria-labelledby="how-to-play-house-rules">
              <h3 id="how-to-play-house-rules">{houseRuleTexts[language].inThisGame}</h3>
              <ul>
                {houseRules.map((rule) => {
                  const { title, text } = describeHouseRule(rule, editionId, language, houseRules)
                  return <li key={rule}><strong>{title}.</strong> {text}</li>
                })}
              </ul>
            </section>
          )}
          <ul className="how-to-play__topics">
            {(Object.keys(FIGURES) as HowToPlayTopic[]).map((topic) => (
              <li key={topic}>
                <span className="how-to-play__figure" aria-hidden="true">{FIGURES[topic]}</span>
                <h3>{help.topics[topic].title}</h3>
                <p>{topic === 'buy' && houseRules.includes('noAuctions') ? houseRuleTexts[language].buying : help.topics[topic].text}</p>
              </li>
            ))}
          </ul>
        </dialog>,
        document.body,
      )}
    </>
  )
}
