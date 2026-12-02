// ---------------------------------------------------------------------------
// Single source of truth for plan copy shown to users (pricing page, upgrade
// modal, signup). Numeric limits come from PLAN_LIMITS so copy can't drift
// from enforcement.
// ---------------------------------------------------------------------------
import { PLAN_LIMITS } from '@/lib/cap-enforcement'

export const PRO_PRICE_LABEL = '$6/mo'
export const PRO_PRICE_AMOUNT = '$6'

const fmt = (n: number) => n.toLocaleString('en-US')

export const FREE_FEATURES = [
  `${fmt(PLAN_LIMITS.free.boards)} board`,
  `${fmt(PLAN_LIMITS.free.tasksPerBoard)} active tasks per board`,
  'Unlimited task archive',
  'Email summaries',
] as const

export const PRO_FEATURES = [
  `Up to ${fmt(PLAN_LIMITS.pro.boards)} boards`,
  `${fmt(PLAN_LIMITS.pro.tasksPerBoard)} active tasks per board`,
  'Unlimited task archive',
  'Email summaries',
  'Priority email support',
] as const

/** One-line pitch used by the limit-hit modal. */
export function limitMessage(reason: 'board_limit' | 'task_limit' | 'general'): string {
  switch (reason) {
    case 'board_limit':
      return `Free includes ${fmt(PLAN_LIMITS.free.boards)} board. Pro gives you up to ${fmt(PLAN_LIMITS.pro.boards)} boards and ${fmt(PLAN_LIMITS.pro.tasksPerBoard)} tasks per board.`
    case 'task_limit':
      return `This board has reached the Free limit of ${fmt(PLAN_LIMITS.free.tasksPerBoard)} active tasks. Archive some tasks, or go Pro for ${fmt(PLAN_LIMITS.pro.tasksPerBoard)} per board and up to ${fmt(PLAN_LIMITS.pro.boards)} boards.`
    default:
      return `Pro gives you up to ${fmt(PLAN_LIMITS.pro.boards)} boards and ${fmt(PLAN_LIMITS.pro.tasksPerBoard)} tasks per board.`
  }
}
