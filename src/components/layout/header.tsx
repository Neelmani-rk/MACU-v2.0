"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Car, Menu, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';
import { Sheet, SheetContent, SheetTrigger } from '../ui/sheet';
import React from 'react';
import { useSchedule } from '@/contexts/schedule-context';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';

const navItems = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/upload', label: 'Upload Schedule' },
  { href: '/fleet-planner', label: 'Fleet Planner' },
  { href: '/configuration', label: 'Configuration' },
];

const SheetStatusIndicator = () => {
    const { isConnected, isLoading } = useSchedule();

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "h-3 w-3 rounded-full",
                            isConnected ? "bg-green-500 animate-pulse" : "bg-red-500"
                        )}></div>
                        <span className="text-sm text-muted-foreground hidden sm:inline">
                            {isConnected ? "Connected" : "Offline"}
                        </span>
                    </div>
                </TooltipTrigger>
                <TooltipContent>
                    <p>{isConnected ? "Connected to Google Sheets" : "Not Connected. Using local data."}</p>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}

export function AppHeader() {
  const pathname = usePathname();
  const [isMounted, setIsMounted] = React.useState(false);

  React.useEffect(() => {
    setIsMounted(true);
  }, []);


  return (
    <header className="sticky top-0 flex h-16 items-center border-b bg-background px-4 md:px-6 z-50">
      
      {isMounted && (
        <>
          {/* Mobile Menu */}
          <div className="md:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                >
                  <Menu className="h-5 w-5" />
                  <span className="sr-only">Toggle navigation menu</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="left">
                <nav className="grid gap-6 text-lg font-medium">
                  <Link
                      href="/dashboard"
                      className="flex items-center gap-2 text-lg font-semibold"
                      >
                      <Car className="h-6 w-6 text-primary" />
                      <span >MACU Fleetly</span>
                  </Link>
                  {navItems.map((item) => (
                      <Link
                          key={item.href}
                          href={item.href}
                          className={cn(
                              "hover:text-foreground",
                              pathname === item.href ? "text-foreground" : "text-muted-foreground"
                          )}
                      >
                          {item.label}
                      </Link>
                  ))}
                </nav>
              </SheetContent>
            </Sheet>
          </div>
        
          {/* Desktop Navigation */}
          <div className="flex w-full items-center">
            {/* Logo */}
            <Link
              href="/dashboard"
              className="hidden md:flex items-center gap-2 text-lg font-semibold md:text-base"
            >
              <Car className="h-6 w-6 text-primary" />
              <span>MACU Fleetly</span>
            </Link>
            
            {/* Centered Navigation Links */}
            <nav className="hidden md:flex flex-grow justify-center">
              <div className="flex items-center gap-5 lg:gap-8">
                {navItems.map((item) => (
                    <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                            "transition-colors hover:text-foreground text-sm font-medium",
                            pathname === item.href ? "text-foreground" : "text-muted-foreground"
                        )}
                    >
                        {item.label}
                    </Link>
                ))}
              </div>
            </nav>
            
            {/* User Menu */}
            <div className="flex items-center gap-4 md:gap-2 lg:gap-4 ml-auto">
                <SheetStatusIndicator />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src="https://picsum.photos/100" alt="User avatar" data-ai-hint="person" />
                      <AvatarFallback>MU</AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>My Account</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem>Settings</DropdownMenuItem>
                  <DropdownMenuItem>Support</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem>Logout</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
