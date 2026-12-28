"use client";
import Link from "next/link";

export function rememberReferral(_code?:string | null) {}
export function AuthForm({onDone}:{
  mode:"sign-in"|"sign-up"|"modal"; returnTo?:string;referralCode?:string;onDone?:()=>void;
}) {
  return <div className="w-auth-form">
    <p className="w-auth-lead">This is a demo with sample homes. Sign-in, saved searches and sending requests are unavailable.</p>
    {onDone ? <button type="button" className="w-black-button" onClick={onDone}>Continue browsing</button>
      : <Link className="w-black-button" href="/search">Browse rentals</Link>}
  </div>;
}
