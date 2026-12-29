"use client";
import {useState, type ReactNode} from 'react';
import Link from 'next/link';
import {House,CaretLeft,CaretRight} from '@/components/icons';
import {SaveRentalButton} from '@/components/public-experience/save-rental-button';
import {cn} from '@/lib/utils';
import './public-experience/search.css';
/** Whole dollars without ".00"; cents only when the rent has them. */
export function monthlyPrice(n:number){return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2}).format(n);}
/** "Studio", "1 bedroom" or "3 bedrooms". */
export function roomsLabel(bedrooms:number){return bedrooms===0?'Studio':`${bedrooms} ${bedrooms===1?'bedroom':'bedrooms'}`;}
export interface ListingCardData{_id:string;featured?:boolean;title:string;city:string;state:string;price:number;bedrooms:number;bathrooms:number;propertyType:string;photos:string[];petFriendly:boolean;parkingIncluded:boolean;utilitiesIncluded:boolean;availableFrom:number;minStay:number;}
export function ListingCard({listing,className,href:customHref,framePhoto}:{listing:ListingCardData;className?:string;href?:string;framePhoto?:(photo:ReactNode)=>ReactNode}){
 const [photo,setPhoto]=useState(0),current=Math.min(photo,Math.max(0,listing.photos.length-1));
 const href=customHref??`/listings/${listing._id}`;
 const cover = <Link prefetch={false} href={href} aria-label={`View ${listing.title}`}>{listing.photos[current]?<img key={listing.photos[current]} src={listing.photos[current]} alt={listing.title} loading="lazy"/>:<span className="w-card-placeholder"><House size={32}/><span>Photos coming soon</span></span>}</Link>;
 return <article className={cn('public-rental-card w-property-card',className)}><div className="w-card-photo">{framePhoto ? framePhoto(cover) : cover}<SaveRentalButton listingId={listing._id}/>{listing.featured&&<span className="w-card-tier">Sponsored</span>}{listing.photos.length>1&&<><button type="button" className="w-photo-prev w-icon-button" aria-label={`Previous photo of ${listing.title}`} onClick={()=>setPhoto((current-1+listing.photos.length)%listing.photos.length)}><CaretLeft size={17}/></button><button type="button" className="w-photo-next w-icon-button" aria-label={`Next photo of ${listing.title}`} onClick={()=>setPhoto((current+1)%listing.photos.length)}><CaretRight size={17}/></button><div className="w-photo-progress" aria-label={`Photo ${current+1} of ${listing.photos.length}`}><span style={{width:`${100/listing.photos.length}%`,transform:`translateX(${current*100}%)`}}/></div></>}</div><div className="w-card-copy"><p className="w-card-location">{listing.city}, {listing.state}</p><h3><Link prefetch={false} href={href}>{listing.title}</Link></h3><p className="w-card-meta">{roomsLabel(listing.bedrooms)} · {monthlyPrice(listing.price)} / month</p></div></article>;
}
export default ListingCard;
