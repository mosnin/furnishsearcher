"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { ProfileAvatar } from "@/components/profile-avatar";
import { WorkspaceSwitch } from "@/components/auth/workspace-switch";
import { useAuthState, useCurrentAccount, useSignOutTo } from "@/components/auth/use-account";
import { usePathname } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import { List, X } from "@/components/icons";
import { SearchPill } from "@/components/public-experience/search-pill";
import { Brand } from "@/components/brand";
import { usePublicAuth } from "@/components/public-experience/auth-context";
import { NotificationBell } from "@/components/notification-bell";
import { SkipLink } from "@/components/skip-link";
export default function Navbar(){
  const signOutTo = useSignOutTo();
 const account = useCurrentAccount();
 const {isSignedIn,user}=useAuthState(),path=usePathname();
 const [scrolled,setScrolled]=useState(false),[menuOpen,setMenuOpen]=useState(false);
 useEffect(()=>{const update=()=>setScrolled(window.scrollY>8);update();window.addEventListener('scroll',update,{passive:true});return()=>window.removeEventListener('scroll',update);},[]);
 useEffect(()=>{setMenuOpen(false);},[path]);
 const openAuth=usePublicAuth();
 const home=path==='/',showSearch=home||path.startsWith('/search')||path.startsWith('/listings');
 return <><SkipLink/><header className="w-header" data-scrolled={scrolled} data-hero={home&&!scrolled} data-home={home}>
   <Link href="/" className="w-brand"><Brand size={34}/></Link>
   {showSearch&&<div className="w-header-search"><Suspense fallback={<span>Start your search</span>}><SearchPill/></Suspense></div>}
   <div className="w-header-actions">{(path==="/privacy"||path==="/terms")&&<span id="getaway-reading-slot" />}<Link className="w-owner-link" href={isSignedIn?'/search':'/list-your-property'}>{isSignedIn?'Explore rentals':'For property owners'}</Link>{isSignedIn&&<NotificationBell variant="public"/>}{isSignedIn&&<Link href="/account" className="w-account-avatar" aria-label="Your account"><ProfileAvatar name={account?.displayName || account?.name || user?.name || "Your account"} src={account?.profilePhoto} /></Link>}
   <Menu.Root open={menuOpen} onOpenChange={setMenuOpen}><Menu.Trigger className="w-icon-button w-menu-trigger" aria-label={menuOpen?'Close account menu':'Open account menu'}><span className="w-menu-symbol" data-open={menuOpen}>{menuOpen?<X size={21}/>:<List size={21}/>}</span></Menu.Trigger><Menu.Portal><Menu.Positioner side="bottom" align="end" sideOffset={12} className="w-menu-positioner"><Menu.Popup className="furnish-ui w-account-menu">
   {isSignedIn?<><WorkspaceSwitch menu="public"/><Menu.LinkItem render={<Link href="/account"/>}>View profile</Menu.LinkItem>{account?.role === "landlord" ? <><Menu.LinkItem render={<Link href="/dashboard/landlord/listings"/>}>Your listings</Menu.LinkItem><Menu.LinkItem render={<Link href="/dashboard/inquiries"/>}>Stay requests</Menu.LinkItem></> : account?.role === "tenant" ? <><Menu.LinkItem render={<Link href="/account/stays"/>}>View stays</Menu.LinkItem><Menu.LinkItem render={<Link href="/account/saved"/>}>View wishlist</Menu.LinkItem></> : null}<Menu.LinkItem render={<Link href="/dashboard/messages"/>}>View messages</Menu.LinkItem><Menu.LinkItem render={<Link href="/dashboard/notifications"/>}>View notifications</Menu.LinkItem><Menu.Separator/></>:<><Menu.Item onClick={()=>openAuth()}>Sign in or sign up</Menu.Item><Menu.Separator/></>}
   <Menu.LinkItem render={<Link href="/list-your-property"/>}>List your property</Menu.LinkItem><Menu.LinkItem render={<Link href="/resources"/>}>Traveler resources</Menu.LinkItem><Menu.LinkItem render={<Link href="/contact"/>}>Visit help center</Menu.LinkItem>{isSignedIn&&<><Menu.LinkItem render={<Link href="/dashboard"/>}>Open your dashboard</Menu.LinkItem><Menu.Separator/><Menu.Item onClick={()=>void signOutTo('/')}>Sign out</Menu.Item></>}
   </Menu.Popup></Menu.Positioner></Menu.Portal></Menu.Root></div>
 </header>{home&&<div className="w-home-header-space"/>}
 </>;
}
