'use client'

import { Crown } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { usePaddle } from '@/components/paddle-provider'
import { limitMessage, PRO_PRICE_LABEL } from '@/lib/plans'

interface UpgradeModalProps {
  isOpen: boolean
  onClose: () => void
  reason?: 'board_limit' | 'task_limit' | 'general'
}

/** Shown when a Free user hits a limit. One sentence, one price, one button. */
export function UpgradeModal({ isOpen, onClose, reason = 'general' }: UpgradeModalProps) {
  const { openCheckout } = usePaddle()

  const handleUpgrade = () => {
    onClose()
    openCheckout()
  }

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-yellow-500" />
            {reason === 'task_limit' ? 'This board is full' : 'Upgrade to Pro'}
          </DialogTitle>
          <DialogDescription className="text-base pt-2">
            {limitMessage(reason)}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {PRO_PRICE_LABEL}, cancel anytime. 30-day money-back guarantee.
        </p>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={onClose}>Not now</Button>
          <Button onClick={handleUpgrade}>
            <Crown className="mr-2 h-4 w-4" />
            Upgrade, {PRO_PRICE_LABEL}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
