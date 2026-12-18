"use client";
import { useRef, useState } from "react";
import { Slider } from "@base-ui/react/slider";
import { Heart, Minus, Plus, SlidersHorizontal } from "@phosphor-icons/react";
import { Button, Input, Widget } from "@/components/ui-system/primitives";
import {
  CardSkeletonGrid,
  NumberPop,
  Reveal,
  ScrollProgress,
} from "@/components/public-experience/motion";

const SAMPLE_TYPES = ["Apartment", "House", "Room for rent", "Studio"];

/** Specimens for the shared micro-interaction primitives (01 section 12). Sample data only. */
export function InteractionSamples() {
  const [types, setTypes] = useState<string[]>(["Apartment"]);
  const [range, setRange] = useState<number[]>([1500, 4500]);
  const [guests, setGuests] = useState(2);
  const [mode, setMode] = useState("months");
  const [skeletonRun, setSkeletonRun] = useState(0);
  const [count, setCount] = useState(24);
  const scroller = useRef<HTMLDivElement>(null);
  return (
    <section
      className="ds-motion-workshop"
      aria-labelledby="interaction-samples-title"
    >
      <header>
        <h2 id="interaction-samples-title">Micro-interactions</h2>
        <p>
          Shared primitives for every area. They use the motion tokens in
          motion.css, never delay a state change and switch off under reduced
          motion. These controls affect only this workshop.
        </p>
      </header>
      <div className="ds-library-grid ds-interaction-grid">
        <Widget
          title="Press scale"
          description="Text controls settle to .98, round icon controls to .95"
        >
          <div className="ds-library-samples">
            <Button>Dashboard action</Button>
            <Button variant="secondary">Secondary</Button>
          </div>
          <div className="ds-library-samples ds-public-specimen">
            <button type="button" className="w-black-button">
              Search
            </button>
            <button type="button" className="w-owner-link">
              For property owners
            </button>
            <button type="button" className="w-filter-trigger">
              <SlidersHorizontal size={17} />
              Filters
            </button>
            <button
              type="button"
              className="w-icon-button"
              aria-label="Sample icon action"
            >
              <Heart size={17} />
            </button>
          </div>
        </Widget>
        <Widget
          title="Chip pop"
          description="Plays only when a chip becomes selected, never on mount"
        >
          <div className="ds-widget-body ds-public-specimen ds-interaction-stack">
            <div className="w-filter-pills">
              {SAMPLE_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={types.includes(type)}
                  onClick={() =>
                    setTypes((current) =>
                      current.includes(type)
                        ? current.filter((value) => value !== type)
                        : [...current, type],
                    )
                  }
                >
                  {type}
                </button>
              ))}
            </div>
            <div
              className="w-segmented"
              role="group"
              aria-label="Sample date mode"
            >
              {[
                ["dates", "Dates"],
                ["months", "Months"],
                ["flexible", "Flexible"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </Widget>
        <Widget
          title="Price slider and counter"
          description="Public filter controls with visible thumbs and focus"
        >
          <div className="ds-widget-body ds-public-specimen w-filters">
            <Slider.Root
              className="w-price-slider"
              value={range}
              min={0}
              max={10000}
              step={50}
              onValueChange={(value) => setRange(value as number[])}
            >
              <Slider.Control>
                <Slider.Track>
                  <Slider.Indicator />
                </Slider.Track>
                <Slider.Thumb index={0} aria-label="Sample minimum rent" />
                <Slider.Thumb index={1} aria-label="Sample maximum rent" />
              </Slider.Control>
            </Slider.Root>
            <div className="w-price-fields">
              {(["Minimum", "Maximum"] as const).map((label, index) => (
                <label key={label}>
                  {label}
                  <span>
                    <b>$</b>
                    <Input
                      aria-label={`Sample ${label.toLowerCase()} rent`}
                      type="number"
                      min={0}
                      value={range[index]}
                      onChange={(event) => {
                        const next = [...range];
                        next[index] = Number(event.target.value) || 0;
                        setRange(next);
                      }}
                    />
                  </span>
                </label>
              ))}
            </div>
            <div className="w-filter-counter">
              <span>Guests</span>
              <div>
                <button
                  type="button"
                  aria-label="Fewer sample guests"
                  disabled={guests <= 1}
                  onClick={() => setGuests((n) => Math.max(1, n - 1))}
                >
                  <Minus size={17} />
                </button>
                <span>{guests}</span>
                <button
                  type="button"
                  aria-label="More sample guests"
                  onClick={() => setGuests((n) => Math.min(30, n + 1))}
                >
                  <Plus size={17} />
                </button>
              </div>
            </div>
          </div>
        </Widget>
        <Widget
          title="Number pop"
          description="Only the aria-hidden copy animates; the value updates at once"
        >
          <div className="ds-widget-body ds-interaction-stack">
            <p className="ds-interaction-number">
              <NumberPop value={count} /> sample rentals
            </p>
            <div className="ds-library-samples ds-flush">
              <Button
                variant="secondary"
                onClick={() => setCount((n) => n + 1)}
              >
                Add one sample
              </Button>
              <Button
                variant="ghost"
                onClick={() => setCount((n) => Math.max(0, n - 1))}
              >
                Remove one
              </Button>
            </div>
          </div>
        </Widget>
        <Widget
          title="Reveal on scroll and scroll progress"
          description="One shared observer; content stays visible without JavaScript"
        >
          <div
            ref={scroller}
            className="ds-reveal-scroller ds-public-specimen"
            tabIndex={0}
            aria-label="Sample scrolling content"
          >
            <ScrollProgress target={scroller} />
            <p className="ds-caption">Scroll this sample.</p>
            {Array.from({ length: 6 }, (_, index) => (
              <Reveal
                key={index}
                as="article"
                index={index % 2}
                className="ds-reveal-sample"
              >
                <strong>Sample section {index + 1}</strong>
                <span>Settles in once when it first scrolls into view.</span>
              </Reveal>
            ))}
          </div>
        </Widget>
        <Widget
          title="Card skeleton"
          description="Matches the property card and pulses once"
          action={
            <Button
              variant="secondary"
              onClick={() => setSkeletonRun((n) => n + 1)}
            >
              Replay
            </Button>
          }
        >
          <div className="ds-widget-body ds-public-specimen">
            <CardSkeletonGrid
              key={skeletonRun}
              count={3}
              columns={3}
              label="Loading sample rentals…"
            />
          </div>
        </Widget>
      </div>
    </section>
  );
}
