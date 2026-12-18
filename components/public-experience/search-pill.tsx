"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { MagnifyingGlass, MapPin, X, CaretLeft, CaretRight, Minus, Plus, Sparkle } from "@phosphor-icons/react";
import { TOP_CITIES } from "@/lib/cities";
import { buildSearchUrl, normalizeSearch, parseSearchParams, type SearchFilters } from "@/lib/search";
import { describeIntent, hasIntent, intentChips, intentFilters, parseIntent, removeChip } from "@/lib/intent";
import { DAY } from "@/lib/stays";
import { errorMessage } from "@/lib/errors";
import "./search.css";
const iso = (n?: number) => n === undefined ? "" : new Date(n).toISOString().slice(0,10);
/** What the Where field shows for the applied search: a place, or the request it parses back from. */
function placeLabel(f: SearchFilters) {
  if (f.propertyId) return f.propertyId;
  if (f.propertyTypes?.length || f.tags?.length || f.text) return describeIntent(f);
  return f.location ?? [f.city, f.state].filter(Boolean).join(", ");
}
/** The Where text as search criteria. Plain places, ZIP codes and property IDs keep the location search. */
export function whereCriteria(text: string, excluded: readonly string[] = []): SearchFilters | null {
  const value = text.trim();
  if (!value || /^fs[ -]?\d+$/i.test(value) || /^\d{5}(-\d{4})?$/.test(value)) return null;
  const parsed = intentFilters(parseIntent(value));
  if (!hasIntent({ ...parsed, text: undefined })) return null;
  return excluded.reduce((f, key) => removeChip(f, key), parsed);
}
const CLEARED: SearchFilters = { location: undefined, city: undefined, state: undefined, propertyId: undefined, propertyGroupId: undefined, mapBounds: undefined, nearLatitude: undefined, nearLongitude: undefined, radiusMiles: undefined, nearLabel: undefined, propertyTypes: undefined, propertyType: undefined, tags: undefined, text: undefined };
export function SearchPill() {
  const router=useRouter(), params=useSearchParams(), query=params.toString(), id=useId();
  const applied=useMemo(()=>{try{return parseSearchParams(new URLSearchParams(query));}catch{return {} as SearchFilters;}},[query]);
  const initialPlace=placeLabel(applied);
  const [place,setPlace]=useState(initialPlace);
  const [excluded,setExcluded]=useState<string[]>([]);
  const criteria=useMemo(()=>place.trim()===initialPlace?null:whereCriteria(place,excluded),[place,excluded,initialPlace]);
  const chips=criteria?intentChips(criteria):[];
  const [start,setStart]=useState(iso(applied.moveIn)),[end,setEnd]=useState(iso(applied.moveOut));
  const [guests,setGuests]=useState(applied.occupants??1),[pets,setPets]=useState(applied.petFriendly??false),[flex,setFlex]=useState(applied.flexibleDays??0);
  const [panel,setPanel]=useState<"where"|"when"|"who"|null>(null),[error,setError]=useState("");
  const anchor=useRef<HTMLDivElement>(null);
  useEffect(()=>{setPlace(placeLabel(applied));setExcluded([]);setStart(iso(applied.moveIn));setEnd(iso(applied.moveOut));setGuests(applied.occupants??1);setPets(applied.petFriendly??false);setFlex(applied.flexibleDays??0);setPanel(null);setError("");},[query]);
  function search(){try{const where=place.trim()===initialPlace?applied:criteria?{...applied,...CLEARED,...criteria}:{...applied,...CLEARED,location:place.trim()||undefined};const next=normalizeSearch({...where,moveIn:start?Date.parse(start):undefined,moveOut:end?Date.parse(end):undefined,occupants:guests,petFriendly:pets||where.petFriendly||undefined,flexibleDays:flex});router.push(buildSearchUrl(next));setPanel(null);setError("");}catch(e){setError(errorMessage(e, "Review your dates."));setPanel("when");}}
  const dates=start&&end?`${new Date(start+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"})} – ${new Date(end+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"})}`:"When";
  const suggestions=TOP_CITIES.filter(c=>`${c.name} ${c.state} ${c.stateCode}`.toLowerCase().includes(place.toLowerCase())).slice(0,5);
  return <Popover.Root open={panel!==null} onOpenChange={open=>{if(!open)setPanel(null);else if(!panel)setPanel("where");}}>
    <div ref={anchor} className="w-search-pill t-resize" role="search" aria-label="Find a monthly stay">
      {([['where',place||'Where'],['when',dates],['who',guests>1?`${guests} guests`:'Who']] as const).map(([key,label])=><Popover.Trigger key={key} id={`${id}-${key}`} onClick={()=>setPanel(key)} className="w-search-segment" data-selected={panel===key} aria-label={key==='where'?'Choose destination':key==='when'?'Choose stay dates':'Choose guests'}>{key==='where'&&<MagnifyingGlass size={19}/>}<span className="t-text-swap" key={label}>{label}</span></Popover.Trigger>)}
      <button type="button" className="w-search-submit" onClick={search}>Search</button>
    </div>
    <Popover.Portal><Popover.Positioner anchor={anchor} side="bottom" align="center" sideOffset={10} collisionPadding={16} className="w-search-positioner"><Popover.Popup className="furnish-ui w-search-popover t-resize" data-panel={panel}>
      <Popover.Close className="w-icon-button w-search-close" aria-label="Close search panel"><X size={18}/></Popover.Close>
      {panel==='where'?<><label className="w-destination-input"><span className="sr-only">Search locations</span><input autoFocus value={place} maxLength={300} onChange={e=>{setPlace(e.target.value);setExcluded([]);}} placeholder="Search a place or describe your stay" onKeyDown={e=>{if(e.key==='Enter')setPanel('when');}}/></label>{criteria&&<div className="w-intent-preview" aria-live="polite"><p>We’ll search for</p><div className="w-intent-chips">{chips.map(chip=><button type="button" key={chip.key} className="w-intent-chip" aria-label={`Remove ${chip.label}`} onClick={()=>setExcluded(keys=>[...keys,chip.key])}><span>{chip.label}</span><X size={13} weight="bold" aria-hidden="true"/></button>)}</div></div>}<div className="w-destinations">{(!place||suggestions.length>0)&&<p>Suggested destinations</p>}{(place?suggestions:TOP_CITIES.filter(c=>c.popular).slice(0,5)).map(c=><button key={`${c.name}-${c.stateCode}`} onClick={()=>{setPlace(`${c.name}, ${c.stateCode}`);setPanel('when');}}><span className="w-location-icon"><MapPin size={22}/></span><span><strong>{c.name}</strong><small>{c.name}, {c.state}, USA</small></span></button>)}{place&&!suggestions.length&&<button onClick={()=>setPanel('when')}><span className="w-location-icon">{criteria?<Sparkle size={22}/>:<MapPin size={22}/>}</span><span><strong>Search “{place.trim()}”</strong><small>{criteria?'Your request, read as the filters above':'City, state, ZIP or property number'}</small></span></button>}</div></>:panel==='when'?<><div className="w-date-toolbar"><div className="w-segmented"><button aria-pressed={flex===0} onClick={()=>setFlex(0)}>Dates</button><button aria-pressed={flex>0} onClick={()=>setFlex(7)}>Flexible</button></div><button className="w-text-button" disabled={!start&&!end} onClick={()=>{setStart('');setEnd('');setError('');}}>Clear dates</button></div><DateRangeCalendar start={start} end={end} onChange={(a,b)=>{setStart(a);setEnd(b);setError('');}}/><div className="w-date-flex">{[0,7,14,30].map(n=><button key={n} aria-pressed={flex===n} onClick={()=>setFlex(n)}>{n?`±${n} days`:'Exact dates'}</button>)}</div><div className="w-date-foot"><span>{start&&end?`${Math.round((Date.parse(end)-Date.parse(start))/DAY)} days selected`:'Choose a stay of 30 days or more.'}</span><button className="w-black-button" onClick={()=>setPanel('who')}>Continue</button></div>{error&&<p role="alert" className="w-search-error t-error-shake is-shaking">{error}</p>}</>:<div className="w-guests"><h2>Who’s coming?</h2><div className="w-counter-row"><span><strong>Guests</strong><small>People staying at the property</small></span><div><button aria-label="Remove guest" disabled={guests<=1} onClick={()=>setGuests(n=>n-1)}><Minus size={17}/></button><span key={guests} className="w-count t-number-pop">{guests}</span><button aria-label="Add guest" disabled={guests>=30} onClick={()=>setGuests(n=>n+1)}><Plus size={17}/></button></div></div><label className="w-pet-choice"><span>Traveling with pets</span><input type="checkbox" checked={pets} onChange={e=>setPets(e.target.checked)}/></label><button className="w-black-button" onClick={search}>Search properties</button></div>}
    </Popover.Popup></Popover.Positioner></Popover.Portal>
  </Popover.Root>;
}
export function DateRangeCalendar({start,end,onChange}:{start:string;end:string;onChange:(a:string,b:string)=>void}){
  const now=new Date(), today=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())).getTime();
  const [month,setMonth]=useState(()=>new Date(start?start+'T12:00:00Z':today).getUTCFullYear()*12+new Date(start?start+'T12:00:00Z':today).getUTCMonth());
  const minimumMonth=new Date(today).getUTCFullYear()*12+new Date(today).getUTCMonth();
  function choose(value:string){if(!start||end||value<=start)onChange(value,'');else onChange(start,value);}
  return <div className="w-calendars"><button className="w-icon-button w-month-prev" aria-label="Previous month" disabled={month<=minimumMonth} onClick={()=>setMonth(m=>m-1)}><CaretLeft size={19}/></button><button className="w-icon-button w-month-next" aria-label="Next month" onClick={()=>setMonth(m=>m+1)}><CaretRight size={19}/></button>{[month,month+1].map((value,idx)=>{const year=Math.floor(value/12),m=value%12,first=Date.UTC(year,m,1),offset=new Date(first).getUTCDay(),count=new Date(Date.UTC(year,m+1,0)).getUTCDate();return <section key={value} className="w-calendar" data-second={idx===1} aria-label={new Date(first).toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})}><h3>{new Date(first).toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})}</h3><div className="w-weekdays" aria-hidden="true">{['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=><span key={d}>{d}</span>)}</div><div className="w-calendar-days">{Array.from({length:offset},(_,i)=><span key={`blank-${i}`}/>)}{Array.from({length:count},(_,i)=>{const n=Date.UTC(year,m,i+1),day=iso(n),selected=day===start||day===end,between=!!start&&!!end&&day>start&&day<end;return <button type="button" key={day} disabled={n<today} aria-label={new Date(n).toLocaleDateString('en-US',{dateStyle:'full',timeZone:'UTC'})} aria-pressed={selected} data-between={between} data-start={day===start} data-end={day===end} onClick={()=>choose(day)}>{i+1}</button>;})}</div></section>;})}</div>;
}
