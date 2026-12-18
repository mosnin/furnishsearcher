"use client";

import { useId } from "react";
import { Plus } from "@phosphor-icons/react";
import { Button, Input } from "@/components/ui-system/primitives";
import { Textarea } from "@/components/ui/textarea";
import {
  ChoiceField,
  Field,
  FieldRow,
  FormSection,
  ItemCard,
  listingFormStyles as ui,
} from "@/components/listing-form";
import { ListingStayPolicyFields } from "@/components/listing-stay-policy-fields";
import { ListingTagPicker } from "@/components/listing-tag-picker";
import type { Id } from "@/convex/_generated/dataModel";
import type { ListingDetails } from "@/lib/listing-details";

/**
 * With `listingId` (an existing listing), it also shows the search tags and
 * the stay policy. Both save themselves and do not send the listing to review.
 */
export function ListingDetailsEditor({
  value,
  onChange,
  listingId,
  tags,
}: {
  value: ListingDetails;
  onChange: (value: ListingDetails) => void;
  listingId?: Id<"listings">;
  tags?: readonly string[];
}) {
  const prefix = useId();
  const patch = (changes: Partial<ListingDetails>) =>
    onChange({ ...value, ...changes });
  return (
    <div className={ui.step}>
      <FormSection
        title="Rooms and beds"
        description={
          <>
            Describe each sleeping area, including shared spaces. For example:
            Bedroom 1, one queen bed.
          </>
        }
      >
        {value.rooms.map((room, index) => (
          <ItemCard key={index}>
            <div className="ds-field">
              <label htmlFor={`${prefix}-room-${index}`}>Room name</label>
              <Input
                id={`${prefix}-room-${index}`}
                maxLength={80}
                value={room.name}
                onChange={(e) =>
                  patch({
                    rooms: value.rooms.map((r, i) =>
                      i === index ? { ...r, name: e.target.value } : r,
                    ),
                  })
                }
              />
            </div>
            <div className="ds-field">
              <label htmlFor={`${prefix}-beds-${index}`}>Beds and sizes</label>
              <Input
                id={`${prefix}-beds-${index}`}
                maxLength={300}
                value={room.beds}
                onChange={(e) =>
                  patch({
                    rooms: value.rooms.map((r, i) =>
                      i === index ? { ...r, beds: e.target.value } : r,
                    ),
                  })
                }
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                patch({ rooms: value.rooms.filter((_, i) => i !== index) })
              }
            >
              Remove room {index + 1}
            </Button>
          </ItemCard>
        ))}
        <Button
          type="button"
          variant="secondary"
          className={ui.addButton}
          disabled={value.rooms.length >= 30}
          onClick={() =>
            patch({
              rooms: [
                ...value.rooms,
                { name: `Bedroom ${value.rooms.length + 1}`, beds: "" },
              ],
            })
          }
        >
          <Plus size={14} />
          Add sleeping area
        </Button>
      </FormSection>
      <FormSection
        title="Bathroom details"
        description={
          <>
            Specify private or shared access and full or half bathrooms. Keep
            the bathroom count above consistent with these details.
          </>
        }
      >
        {(value.bathroomDetails ?? []).map((bathroom, index) => (
          <ItemCard key={index}>
            <div className="ds-field">
              <label htmlFor={`${prefix}-bathroom-${index}`}>
                Bathroom name
              </label>
              <Input
                id={`${prefix}-bathroom-${index}`}
                maxLength={80}
                value={bathroom.name}
                onChange={(e) =>
                  patch({
                    bathroomDetails: value.bathroomDetails!.map((b, i) =>
                      i === index ? { ...b, name: e.target.value } : b,
                    ),
                  })
                }
              />
            </div>
            <div className="ds-field">
              <label htmlFor={`${prefix}-bath-description-${index}`}>
                Access and facilities
              </label>
              <Input
                id={`${prefix}-bath-description-${index}`}
                maxLength={300}
                value={bathroom.description}
                placeholder="Private full bath with step-free shower"
                onChange={(e) =>
                  patch({
                    bathroomDetails: value.bathroomDetails!.map((b, i) =>
                      i === index ? { ...b, description: e.target.value } : b,
                    ),
                  })
                }
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                patch({
                  bathroomDetails: value.bathroomDetails!.filter(
                    (_, i) => i !== index,
                  ),
                })
              }
            >
              Remove bathroom {index + 1}
            </Button>
          </ItemCard>
        ))}
        <Button
          type="button"
          variant="secondary"
          className={ui.addButton}
          disabled={(value.bathroomDetails?.length ?? 0) >= 30}
          onClick={() =>
            patch({
              bathroomDetails: [
                ...(value.bathroomDetails ?? []),
                {
                  name: `Bathroom ${(value.bathroomDetails?.length ?? 0) + 1}`,
                  description: "",
                },
              ],
            })
          }
        >
          <Plus size={14} />
          Add bathroom details
        </Button>
      </FormSection>
      <FormSection
        title="Fees and deposits"
        description={
          <>
            List charges in USD separately from monthly rent. Include cleaning,
            application, pet and security charges when applicable. These are
            disclosures; payment terms are agreed directly with the traveler.
          </>
        }
      >
        {value.fees.map((fee, index) => (
          <ItemCard key={index}>
            <div className="ds-field">
              <label htmlFor={`${prefix}-fee-${index}`}>Charge name</label>
              <Input
                id={`${prefix}-fee-${index}`}
                maxLength={80}
                value={fee.name}
                onChange={(e) =>
                  patch({
                    fees: value.fees.map((f, i) =>
                      i === index ? { ...f, name: e.target.value } : f,
                    ),
                  })
                }
              />
            </div>
            <div className="ds-field">
              <label htmlFor={`${prefix}-amount-${index}`}>Amount (USD)</label>
              <Input
                id={`${prefix}-amount-${index}`}
                type="number"
                min={0}
                max={1000000}
                step="0.01"
                value={fee.amount}
                onChange={(e) =>
                  patch({
                    fees: value.fees.map((f, i) =>
                      i === index
                        ? { ...f, amount: Number(e.target.value) }
                        : f,
                    ),
                  })
                }
              />
            </div>
            <ChoiceField
              label="When charged"
              value={fee.frequency}
              onValueChange={(next) =>
                patch({
                  fees: value.fees.map((f, i) =>
                    i === index
                      ? { ...f, frequency: next as "once" | "monthly" }
                      : f,
                  ),
                })
              }
              options={[
                { value: "once", label: "One time" },
                { value: "monthly", label: "Monthly" },
              ]}
            />
            <ChoiceField
              label="Refund terms"
              value={fee.refundable ? "yes" : "no"}
              onValueChange={(next) =>
                patch({
                  fees: value.fees.map((f, i) =>
                    i === index ? { ...f, refundable: next === "yes" } : f,
                  ),
                })
              }
              options={[
                { value: "no", label: "Nonrefundable" },
                { value: "yes", label: "Refundable, subject to rental terms" },
              ]}
            />
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                patch({ fees: value.fees.filter((_, i) => i !== index) })
              }
            >
              Remove charge {index + 1}
            </Button>
          </ItemCard>
        ))}
        <Button
          type="button"
          variant="secondary"
          className={ui.addButton}
          disabled={value.fees.length >= 20}
          onClick={() =>
            patch({
              fees: [
                ...value.fees,
                { name: "", amount: 0, refundable: false, frequency: "once" },
              ],
            })
          }
        >
          <Plus size={14} />
          Add fee or deposit
        </Button>
      </FormSection>
      {listingId && (
        <ListingTagPicker listingId={listingId} initialTags={tags ?? []} />
      )}
      <FormSection title="House rules">
        <FieldRow>
          <ChoiceField
            label="Smoking policy"
            value={value.smoking}
            onValueChange={(next) =>
              patch({ smoking: next as ListingDetails["smoking"] })
            }
            options={[
              { value: "unspecified", label: "Not specified" },
              { value: "prohibited", label: "Smoking prohibited" },
              { value: "allowed", label: "Smoking allowed" },
            ]}
          />
          <Field label="Maximum vehicles" optional>
            <Input
              type="number"
              min={0}
              max={30}
              step={1}
              value={value.maxVehicles ?? ""}
              onChange={(e) =>
                patch({
                  maxVehicles:
                    e.target.value === "" ? undefined : Number(e.target.value),
                })
              }
            />
          </Field>
        </FieldRow>
        <div className="ds-field">
          <label htmlFor={`${prefix}-rules`}>Additional rules</label>
          <Textarea
            id={`${prefix}-rules`}
            maxLength={4000}
            value={value.rules}
            onChange={(e) => patch({ rules: e.target.value })}
            placeholder="Quiet hours, guests, shared spaces and pet restrictions"
          />
        </div>
        {listingId && <ListingStayPolicyFields listingId={listingId} />}
      </FormSection>
      <FormSection
        title="Nearby facilities"
        description={
          <>
            Add nearby hospitals, workplaces or transit. Distances are your
            estimates in miles and will be labeled that way.
          </>
        }
      >
        {value.facilities.map((facility, index) => (
          <ItemCard key={index}>
            <div className="ds-field">
              <label htmlFor={`${prefix}-facility-${index}`}>
                Facility name
              </label>
              <Input
                id={`${prefix}-facility-${index}`}
                maxLength={160}
                value={facility.name}
                onChange={(e) =>
                  patch({
                    facilities: value.facilities.map((f, i) =>
                      i === index ? { ...f, name: e.target.value } : f,
                    ),
                  })
                }
              />
            </div>
            <div className="ds-field">
              <label htmlFor={`${prefix}-distance-${index}`}>
                Estimated distance (miles)
              </label>
              <Input
                id={`${prefix}-distance-${index}`}
                type="number"
                min={0}
                max={500}
                step="0.1"
                value={facility.miles}
                onChange={(e) =>
                  patch({
                    facilities: value.facilities.map((f, i) =>
                      i === index ? { ...f, miles: Number(e.target.value) } : f,
                    ),
                  })
                }
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                patch({
                  facilities: value.facilities.filter((_, i) => i !== index),
                })
              }
            >
              Remove facility {index + 1}
            </Button>
          </ItemCard>
        ))}
        <Button
          type="button"
          variant="secondary"
          className={ui.addButton}
          disabled={value.facilities.length >= 20}
          onClick={() =>
            patch({ facilities: [...value.facilities, { name: "", miles: 0 }] })
          }
        >
          <Plus size={14} />
          Add nearby facility
        </Button>
      </FormSection>
    </div>
  );
}
