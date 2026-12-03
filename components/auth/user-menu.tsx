'use client'

import { useAuth } from '@/contexts/auth-context'
import { useRouter } from 'next/navigation'
import { isAdminEmail } from '@/lib/admin'
import { usePaddle } from '@/components/paddle-provider'
import { PRO_PRICE_LABEL } from '@/lib/plans'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { CreditCard, Crown, LogOut, ShieldCheck } from 'lucide-react'

export function UserMenu() {
  const { user, signOut } = useAuth()
  const router = useRouter()
  const { plan, hasSubscription, openCheckout, openPortal } = usePaddle()

  if (!user) return null

  const isAdmin = isAdminEmail(user.email)

  const initials = user.email
    ?.split('@')[0]
    .split('.')
    .map(name => name[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'U'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="relative h-8 w-8 rounded-full">
          <Avatar className="h-8 w-8">
            <AvatarImage src={user.image || undefined} alt={user.email || ''} />
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end" forceMount>
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none">
              {user.name || user.email?.split('@')[0] || 'User'}
            </p>
            <p className="text-xs leading-none text-muted-foreground">
              {user.email}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {plan === 'pro' && hasSubscription && (
          <DropdownMenuItem onClick={() => openPortal()}>
            <CreditCard className="mr-2 h-4 w-4" />
            <span>Manage billing</span>
          </DropdownMenuItem>
        )}
        {plan === 'pro' && !hasSubscription && (
          // Pro granted by an admin: no Paddle subscription, so nothing to manage.
          <DropdownMenuItem disabled>
            <Crown className="mr-2 h-4 w-4 text-yellow-500" />
            <span>Pro (complimentary)</span>
          </DropdownMenuItem>
        )}
        {plan === 'free' && (
          <DropdownMenuItem onClick={() => openCheckout()}>
            <Crown className="mr-2 h-4 w-4 text-yellow-500" />
            <span>Upgrade to Pro, {PRO_PRICE_LABEL}</span>
          </DropdownMenuItem>
        )}
        {plan && <DropdownMenuSeparator />}
        {isAdmin && (
          <>
            <DropdownMenuItem onClick={() => router.push('/admin')}>
              <ShieldCheck className="mr-2 h-4 w-4" />
              <span>Admin Panel</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onClick={() => signOut()}>
          <LogOut className="mr-2 h-4 w-4" />
          <span>Log out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
