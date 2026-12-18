import type { ListingDetails as Details } from "@/lib/listing-details";
const money = (amount: number) =>
  amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  });
export function ListingDetails({
  details,
  maxOccupancy,
  petFriendly,
}: {
  details?: Details;
  maxOccupancy?: number;
  petFriendly: boolean;
}) {
  return (
    <div className="w-listing-details">
      {!!details?.rooms.length && (
        <section>
          <h2>Rooms & beds</h2>
          <dl className="w-listing-detail-cards">
            {details.rooms.map((room, i) => (
              <div key={i}>
                <dt>{room.name}</dt>
                <dd>{room.beds}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {!!details?.bathroomDetails?.length && (
        <section>
          <h2>Bathroom details</h2>
          <dl className="w-listing-detail-cards">
            {details.bathroomDetails.map((bathroom, i) => (
              <div key={i}>
                <dt>{bathroom.name}</dt>
                <dd>{bathroom.description}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <section>
        <h2>Fees & deposits</h2>
        {details?.fees.length ? (
          <>
            <dl className="w-listing-detail-rows">
              {details.fees.map((fee, i) => (
                <div key={i}>
                  <dt>
                    <span>{fee.name}</span>
                    <small>
                      {fee.frequency === "monthly" ? "Monthly" : "One time"} ·{" "}
                      {fee.refundable
                        ? "Refundable, subject to rental terms"
                        : "Nonrefundable"}
                    </small>
                  </dt>
                  <dd>{money(fee.amount)}</dd>
                </div>
              ))}
            </dl>
            <p className="w-listing-detail-note">
              Charges are listed by the owner separately from monthly rent.
              Confirm payment timing and refund conditions in your rental
              agreement.
            </p>
          </>
        ) : (
          <p>
            No fee details supplied. Ask the owner about additional charges and
            deposits.
          </p>
        )}
      </section>
      <section>
        <h2>House rules</h2>
        <ul>
          {maxOccupancy !== undefined && (
            <li>Maximum occupancy: {maxOccupancy}</li>
          )}
          {details?.maxVehicles !== undefined && (
            <li>Maximum vehicles: {details.maxVehicles}</li>
          )}
          <li>
            {petFriendly
              ? "Pets allowed; confirm restrictions with the owner"
              : "Pets not allowed"}
          </li>
          <li>
            {details?.smoking === "allowed"
              ? "Smoking allowed"
              : details?.smoking === "prohibited"
                ? "Smoking prohibited"
                : "Smoking policy not specified"}
          </li>
        </ul>
        {details?.rules && (
          <p className="w-listing-detail-prose">{details.rules}</p>
        )}
      </section>
      {!!details?.facilities.length && (
        <section>
          <h2>Nearby facilities</h2>
          <p className="w-listing-detail-note">
            Owner-provided estimates; distances are not verified routes or
            commute times.
          </p>
          <dl className="w-listing-detail-rows">
            {details.facilities.map((facility, i) => (
              <div key={i}>
                <dt>{facility.name}</dt>
                <dd>{facility.miles} miles</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
