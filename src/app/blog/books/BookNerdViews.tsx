"use client";

import React, { ReactNode, useEffect, useState } from "react";
import Link from "next/link";

/* ------------------------------------------------------------------ *
 * View registry
 * ------------------------------------------------------------------ */

const VIEWS = {
  default: "Default",
  geography: "Geography",
  history: "History",
  critical: "Critical",
  seasonal: "Seasonal",
  language: "Language",
  genre: "Genre",
} as const;

type ViewKey = keyof typeof VIEWS;

const isViewKey = (value: string): value is ViewKey => value in VIEWS;

/* ------------------------------------------------------------------ *
 * Small helpers
 * ------------------------------------------------------------------ */

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// UN member states plus the two observer states.
const WORLD_COUNTRIES = 195;

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

const flagFor = (iso: string) =>
  Array.from(iso)
    .map((letter) => String.fromCodePoint(127397 + letter.charCodeAt(0)))
    .join("");

const isoCodes = (book: Book) =>
  book.isoCode
    ?.split(",")
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean) ?? [];

const pubYear = (book: Book) => {
  const year = Number(book.year);
  return Number.isFinite(year) && year > 0 ? year : undefined;
};

// 0 means "never rated" in the Goodreads export, so it's left out of averages.
const rated = (book: Book) =>
  typeof book.rating === "number" && book.rating > 0 ? book.rating : undefined;

const ratingsOf = (books: Book[]) =>
  books.map(rated).filter((rating) => rating !== undefined);

const readDate = (book: Book) => {
  const date = new Date(book.dateRead);
  return { year: date.getFullYear(), month: date.getMonth() };
};

const readStamp = (book: Book) => {
  const { year, month } = readDate(book);
  return year * 12 + month;
};

const average = (values: number[]) =>
  values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : undefined;

const fmtAvg = (value: number | undefined) =>
  value === undefined ? "—" : value.toFixed(1);

const keyOf = (book: Book) =>
  book.reviewLink || `${book.title}-${book.author}-${book.dateRead}`;

const plural = (count: number, word: string) =>
  count === 1
    ? `${count} ${word}`
    : `${count} ${/[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ie` : word}s`;

const pct = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 100) : 0;

// "Kundera, Milan" -> "Milan Kundera"
const authorName = (author: string) => {
  const [last, first] = author.split(",").map((part) => part.trim());
  return first ? `${first} ${last}` : last;
};

function groupBy<K>(books: Book[], keys: (book: Book) => K[]) {
  const groups = new Map<K, Book[]>();
  for (const book of books) {
    for (const key of keys(book)) {
      groups.set(key, [...(groups.get(key) ?? []), book]);
    }
  }
  return groups;
}

/* ------------------------------------------------------------------ *
 * Shared bits of UI
 * ------------------------------------------------------------------ */

/**
 * A bar made of squares. When `max` fits within `cells`, one square is one
 * unit; otherwise it scales down to fit, but anything non-zero keeps at least
 * one square. The track is only as long as `max` needs, so rows stay tight.
 */
function Bar({
  value,
  max,
  cells = 30,
  muted = false,
}: {
  value: number;
  max: number;
  cells?: number;
  muted?: boolean;
}) {
  const track = Math.max(1, Math.min(cells, Math.ceil(max)));
  const filled = value > 0 ? Math.max(1, Math.round((value / max) * track)) : 0;

  return (
    <span
      className={muted ? "nerd-bar nerd-bar-muted" : "nerd-bar"}
      style={{ "--track": track, "--filled": filled } as React.CSSProperties}
      aria-hidden="true"
    />
  );
}

function BookLink({ book }: { book: Book }) {
  return book.reviewLink ? (
    <Link target="_blank" href={book.reviewLink}>
      {book.title}
    </Link>
  ) : (
    <span className="nerd-book-plain">{book.title}</span>
  );
}

function BookList({ books }: { books: Book[] }) {
  return (
    <ul className="nerd-book-list">
      {books.map((book) => (
        <li key={keyOf(book)}>
          <BookLink book={book} />{" "}
          <span className="nerd-dim">
            {authorName(book.author)}
            {pubYear(book) ? `, ${pubYear(book)}` : ""}
            {rated(book) ? ` · ${rated(book)}/5` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The ruled summary strip at the top of every view. */
function Facts({ facts }: { facts: [string, ReactNode][] }) {
  return (
    <dl
      className="nerd-facts"
      style={{ "--facts": facts.length } as React.CSSProperties}
    >
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="nerd-section">
      <h2 className="nerd-heading">
        <span>{title}</span>
        {note && <span className="nerd-dim">{note}</span>}
      </h2>
      {children}
    </section>
  );
}

/** label | bar | count [| extra], expandable to the books behind it. */
function BarRows({
  rows,
  cells = 30,
  label,
  extra,
}: {
  rows: { key: string; label: ReactNode; books: Book[]; muted?: boolean }[];
  cells?: number;
  label?: string;
  extra?: (books: Book[]) => ReactNode;
}) {
  const max = Math.max(1, ...rows.map((row) => row.books.length));

  return (
    <div
      className={extra ? "nerd-rows nerd-rows-extra" : "nerd-rows"}
      style={label ? ({ "--label": label } as React.CSSProperties) : undefined}
    >
      {rows.map((row) => {
        const summary = (
          <>
            <span className="nerd-row-label">{row.label}</span>
            <Bar
              value={row.books.length}
              max={max}
              cells={cells}
              muted={row.muted}
            />
            <span className="nerd-num">{row.books.length || "—"}</span>
            {extra && (
              <span className="nerd-num nerd-dim">{extra(row.books)}</span>
            )}
          </>
        );

        return row.books.length ? (
          <details className="nerd-row-details" key={row.key}>
            <summary className="nerd-row">{summary}</summary>
            <BookList books={row.books} />
          </details>
        ) : (
          <div className="nerd-row" key={row.key}>
            {summary}
          </div>
        );
      })}
    </div>
  );
}

const avgOf = (books: Book[]) => fmtAvg(average(ratingsOf(books)));

function StarText({ rating }: { rating: number }) {
  const full = Math.floor(rating);
  const half = rating - full >= 0.5;
  return (
    <span className="nerd-stars">
      {"*".repeat(full)}
      {half && <span className="nerd-star-half">*</span>}
      <span className="nerd-star-empty">
        {"*".repeat(5 - full - (half ? 1 : 0))}
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Geography
 * ------------------------------------------------------------------ */

// Highest rated first; ties go to rec-list books, then BOTY, then most recent.
const bestFirst = (a: Book, b: Book) =>
  (rated(b) ?? 0) - (rated(a) ?? 0) ||
  Number(!!b.recList) - Number(!!a.recList) ||
  Number(!!b.boty) - Number(!!a.boty) ||
  readStamp(b) - readStamp(a);

function GeographyView({ books }: { books: Book[] }) {
  const countries = Array.from(groupBy(books, isoCodes), ([iso, list]) => ({
    iso,
    name: regionNames.of(iso) ?? iso,
    books: list,
  })).toSorted(
    (a, b) => b.books.length - a.books.length || a.name.localeCompare(b.name),
  );

  const top = countries[0];
  const oneOffs = countries.filter((c) => c.books.length === 1);
  const repeatCountries = countries
    .filter((c) => c.books.length >= 2)
    .map((c) => ({ ...c, avg: average(ratingsOf(c.books)) }))
    .filter((c) => c.avg !== undefined)
    .toSorted((a, b) => b.avg! - a.avg!);
  const bestRated = repeatCountries[0];

  return (
    <>
      <Facts
        facts={[
          [
            "Countries visited",
            <span className="nerd-progress" key="progress">
              <span>
                {countries.length}
                <span className="nerd-dim">/{WORLD_COUNTRIES}</span>
              </span>
              <Bar value={countries.length} max={WORLD_COUNTRIES} cells={20} />
            </span>,
          ],
          [
            "Most read from",
            top
              ? `${flagFor(top.iso)} ${pct(top.books.length, books.length)}% of books`
              : "—",
          ],
          ["Read just once", plural(oneOffs.length, "country")],
        ]}
      />

      <Section
        title="Books by country"
        note="open a row for the list · avg rating"
      >
        <BarRows
          label="20ch"
          rows={countries.map((country, index) => ({
            key: country.iso,
            label: (
              <>
                <span className="nerd-dim">
                  {String(index + 1).padStart(2, "0")}
                </span>{" "}
                <span aria-hidden="true">{flagFor(country.iso)}</span>{" "}
                {country.name}
              </>
            ),
            books: country.books,
          }))}
          extra={avgOf}
        />
      </Section>

      <Section
        title="Best* from each country"
        note="my highest rated book per country"
      >
        <ul className="nerd-best">
          {countries.map((country) => {
            const best = country.books.toSorted(bestFirst)[0]!;
            return (
              <li key={country.iso}>
                <span className="nerd-best-country">
                  <span aria-hidden="true">{flagFor(country.iso)}</span>{" "}
                  {country.name}
                </span>
                <span className="nerd-best-book">
                  <BookLink book={best} />
                  <span className="nerd-dim"> {authorName(best.author)}</span>
                </span>
                {rated(best) && <StarText rating={rated(best)!} />}
              </li>
            );
          })}
        </ul>
      </Section>

      {bestRated && (
        <p className="nerd-aside">
          <span className="nerd-dim">Fun fact:</span> of the countries I&apos;ve
          read more than once, {flagFor(bestRated.iso)} {bestRated.name} rates
          highest at <b>{fmtAvg(bestRated.avg)}/5</b> over{" "}
          {plural(bestRated.books.length, "book")}.
        </p>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ *
 * History (decades of original publication)
 * ------------------------------------------------------------------ */

const LAG_BUCKETS: { label: string; test: (lag: number) => boolean }[] = [
  { label: "Fresh off the press (≤1 yr)", test: (lag) => lag <= 1 },
  { label: "Recent (2–5 yrs)", test: (lag) => lag >= 2 && lag <= 5 },
  { label: "Settled (6–20 yrs)", test: (lag) => lag >= 6 && lag <= 20 },
  { label: "Vintage (21–50 yrs)", test: (lag) => lag >= 21 && lag <= 50 },
  { label: "Antique (50+ yrs)", test: (lag) => lag > 50 },
];

function HistoryView({ books }: { books: Book[] }) {
  const dated = books
    .filter((book) => pubYear(book) !== undefined)
    .toSorted((a, b) => pubYear(a)! - pubYear(b)!);
  const years = dated.map((book) => pubYear(book)!);

  const decades = groupBy(dated, (book) => [
    Math.floor(pubYear(book)! / 10) * 10,
  ]);
  const firstDecade = Math.min(...decades.keys());
  const lastDecade = Math.max(...decades.keys());
  const allDecades = Array.from(
    { length: (lastDecade - firstDecade) / 10 + 1 },
    (_, i) => lastDecade - i * 10,
  );
  const max = Math.max(...Array.from(decades.values(), (list) => list.length));

  const lags = dated.map((book) => ({
    book,
    lag: readDate(book).year - pubYear(book)!,
  }));
  const median = years[Math.floor(years.length / 2)];
  const meanLag = average(lags.map(({ lag }) => Math.max(0, lag)));
  const busiest = Array.from(decades).toSorted(
    (a, b) => b[1].length - a[1].length,
  )[0];

  return (
    <>
      <Facts
        facts={[
          ["Oldest", years[0]],
          ["Median", median],
          ["Busiest decade", busiest ? `${busiest[0]}s` : "—"],
          ["Avg book age", meanLag ? `${Math.round(meanLag)} yrs` : "—"],
        ]}
      />

      <Section title="Decades of first publication">
        <div className="nerd-decades">
          {allDecades.map((decade) => {
            const list = decades.get(decade) ?? [];
            return (
              <div
                className={
                  list.length ? "nerd-decade" : "nerd-decade nerd-decade-empty"
                }
                key={decade}
              >
                <span className="nerd-decade-label">{decade}s</span>
                <span className="nerd-decade-tick" aria-hidden="true" />
                <div className="nerd-decade-body">
                  <div className="nerd-decade-bar">
                    <Bar value={list.length} max={max} />
                    <span className="nerd-num">{list.length || "—"}</span>
                  </div>
                  {list.length > 0 && (
                    <div className="nerd-decade-titles">
                      {list.toReversed().map((book, i) => (
                        <React.Fragment key={keyOf(book)}>
                          {i > 0 && <span className="nerd-dim"> / </span>}
                          <span
                            title={`${authorName(book.author)}, ${pubYear(book)}`}
                          >
                            <BookLink book={book} />
                            <span className="nerd-dim">
                              {" "}
                              ’{String(pubYear(book)).slice(2)}
                            </span>
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Time Machine" note="How old a book was when I read it">
        <BarRows
          label="28ch"
          rows={LAG_BUCKETS.map((bucket) => ({
            key: bucket.label,
            label: bucket.label,
            books: lags
              .filter(({ lag }) => bucket.test(lag))
              .map(({ book }) => book),
          }))}
        />
      </Section>
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Critical (ratings, authors, picks)
 * ------------------------------------------------------------------ */

function CriticalView({ books }: { books: Book[] }) {
  const ratings = ratingsOf(books);
  const steps = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1];
  const histogram = steps
    .map((step) => ({
      step,
      books: books.filter((book) => rated(book) === step),
    }))
    .filter((row) => row.books.length > 0 || Number.isInteger(row.step));

  const repeatAuthors = Array.from(
    groupBy(books, (book) => [book.author]),
    ([author, list]) => ({
      author,
      books: list,
      avg: average(ratingsOf(list)),
    }),
  )
    .filter((entry) => entry.books.length > 1)
    .toSorted(
      (a, b) => b.books.length - a.books.length || (b.avg ?? 0) - (a.avg ?? 0),
    );

  const yearAverages = Array.from(
    groupBy(books, (book) => [readDate(book).year]),
    ([year, list]) => ({
      year,
      count: list.length,
      avg: average(ratingsOf(list)),
    }),
  ).toSorted((a, b) => b.year - a.year);
  const ranked = yearAverages
    .filter((y) => y.count >= 3 && y.avg !== undefined)
    .toSorted((a, b) => b.avg! - a.avg!);
  const kindest = ranked[0];
  const harshest = ranked.at(-1);

  const fiveStars = books.filter((book) => rated(book) === 5);
  const shelf = books
    .filter((book) => book.boty)
    .toSorted((a, b) => readDate(b).year - readDate(a).year);
  const recs = books.filter((book) => book.recList);
  const snubbed = fiveStars.filter((book) => !book.recList);

  return (
    <>
      <Facts
        facts={[
          ["Average", `${fmtAvg(average(ratings))}/5`],
          ["Perfect 5s", fiveStars.length],
          [
            "Kindest year",
            kindest ? `${kindest.year} · ${fmtAvg(kindest.avg)}` : "—",
          ],
          [
            "Harshest year",
            harshest ? `${harshest.year} · ${fmtAvg(harshest.avg)}` : "—",
          ],
        ]}
      />

      <Section title="Rating spread" note={`${ratings.length} rated books`}>
        <BarRows
          label="6ch"
          rows={histogram.map((row) => ({
            key: String(row.step),
            label: <StarText rating={row.step} />,
            books: row.books,
            muted: !Number.isInteger(row.step),
          }))}
        />
      </Section>

      <div className="nerd-columns">
        <Section title="Repeat offenders" note="authors read 2+ times">
          <table className="nerd-table">
            <tbody>
              {repeatAuthors.map((entry) => (
                <tr key={entry.author}>
                  <td>{authorName(entry.author)}</td>
                  <td className="nerd-num">×{entry.books.length}</td>
                  <td className="nerd-num nerd-dim">{fmtAvg(entry.avg)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title="Generosity by year" note="one square = half a star">
          <table className="nerd-table">
            <tbody>
              {yearAverages.map((entry) => (
                <tr key={entry.year}>
                  <td>{entry.year}</td>
                  <td>
                    <Bar value={(entry.avg ?? 0) * 2} max={10} />
                  </td>
                  <td className="nerd-num">{fmtAvg(entry.avg)}</td>
                  <td className="nerd-num nerd-dim">n={entry.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      </div>

      <Section title="Book of the year shelf">
        <ol className="nerd-shelf">
          {shelf.map((book) => (
            <li key={keyOf(book)}>
              <span className="nerd-shelf-year">{readDate(book).year}</span>
              <span className="nerd-shelf-spine">
                <BookLink book={book} />
              </span>
              <span className="nerd-dim">{authorName(book.author)}</span>
            </li>
          ))}
        </ol>
      </Section>

      <p className="nerd-aside">
        {recs.length} of {books.length} books ({pct(recs.length, books.length)}
        %) made the rec list.
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Seasonal (reading pace)
 * ------------------------------------------------------------------ */

function SeasonalView({ books }: { books: Book[] }) {
  const grid = new Map<number, number[]>();
  for (const book of books) {
    const { year, month } = readDate(book);
    if (!grid.has(year)) grid.set(year, Array(12).fill(0));
    grid.get(year)![month]++;
  }
  const newest = Math.max(...grid.keys());
  const years = Array.from(
    { length: newest - Math.min(...grid.keys()) + 1 },
    (_, i) => newest - i,
  );
  const cellMax = Math.max(...Array.from(grid.values()).flat());

  const monthTotals = Array.from({ length: 12 }, (_, month) =>
    Array.from(grid.values()).reduce((sum, row) => sum + row[month], 0),
  );
  const favouriteMonth = monthTotals.indexOf(Math.max(...monthTotals));
  const bestYear = years
    .map((year) => ({
      year,
      count: (grid.get(year) ?? []).reduce((a, b) => a + b, 0),
    }))
    .toSorted((a, b) => b.count - a.count)[0];

  const shade = (count: number) =>
    count === 0 ? 0 : Math.min(4, Math.ceil((count / cellMax) * 4));

  return (
    <>
      <Facts
        facts={[
          [
            "Best year",
            bestYear ? `${bestYear.year} · ${bestYear.count}` : "—",
          ],
          ["Most in a month", cellMax],
          ["Favourite month", MONTHS[favouriteMonth]],
        ]}
      />

      <Section title="Reading heatmap" note="books finished per month">
        <div className="nerd-heatmap-scroll">
          <table className="nerd-heatmap">
            <thead>
              <tr>
                <th />
                {MONTHS.map((month) => (
                  <th key={month}>{month[0]}</th>
                ))}
                <th className="nerd-num">Σ</th>
              </tr>
            </thead>
            <tbody>
              {years.map((year) => {
                const row = grid.get(year) ?? Array(12).fill(0);
                return (
                  <tr key={year}>
                    <th>{year}</th>
                    {row.map((count, month) => (
                      <td
                        className={`nerd-heat nerd-heat-${shade(count)}`}
                        key={month}
                        title={`${MONTHS[month]} ${year}: ${plural(count, "book")}`}
                      >
                        {count || ""}
                      </td>
                    ))}
                    <td className="nerd-num">
                      {row.reduce((a, b) => a + b, 0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="nerd-legend nerd-dim">
          less{" "}
          {[0, 1, 2, 3, 4].map((level) => (
            <span className={`nerd-heat-key nerd-heat-${level}`} key={level} />
          ))}{" "}
          more
        </div>
      </Section>

      <Section title="Seasonality" note="all years stacked by month">
        <div className="nerd-seasons">
          {monthTotals.map((total, month) => (
            <div className="nerd-season" key={month}>
              <span className="nerd-num">{total}</span>
              <span
                className="nerd-season-bar"
                style={{
                  height: `${(total / Math.max(...monthTotals)) * 100}%`,
                }}
              />
              <span className="nerd-dim">{MONTHS[month]}</span>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Language + Genre (fed by scripts/enrich-books.mjs, from Wikidata)
 * ------------------------------------------------------------------ */

function Coverage({
  books,
  has,
  fields,
}: {
  books: Book[];
  has: (book: Book) => boolean;
  fields: string[];
}) {
  const filled = books.filter(has).length;
  const missing = books.filter((book) => !has(book));

  return (
    <Section
      title="Data coverage"
      note={`${filled}/${books.length} books · source: Wikidata`}
    >
      <details className="nerd-row-details">
        <summary className="nerd-row nerd-coverage">
          <span className="nerd-row-label">
            {fields.map((field) => (
              <code key={field}>{field} </code>
            ))}
          </span>
          <Bar value={filled} max={books.length} cells={20} />
          <span className="nerd-num">{pct(filled, books.length)}%</span>
        </summary>
        {missing.length > 0 && (
          <>
            <p className="nerd-dim nerd-small">
              Not on Wikidata yet, fill these in by hand in assets/books.json:
            </p>
            <BookList books={missing} />
          </>
        )}
      </details>
    </Section>
  );
}

function NeedsData({ pitch, snippet }: { pitch: string; snippet: string }) {
  return (
    <>
      <div className="nerd-placeholder-banner">
        <span className="nerd-placeholder-tag">needs data</span>
        <span>{pitch}</span>
      </div>
      <Section
        title="To unlock"
        note="run node scripts/enrich-books.mjs --write"
      >
        <pre className="nerd-snippet">{snippet}</pre>
      </Section>
    </>
  );
}

const isEnglish = (book: Book) => book.originalLanguage === "English";

function LanguageView({ books }: { books: Book[] }) {
  const known = books.filter((book) => book.originalLanguage);
  if (!known.length) {
    return (
      <NeedsData
        pitch="Which languages I read in language, and how translated books rate against English originals."
        snippet={`"originalLanguage": "Czech",\n"translator": "Michael Henry Heim"`}
      />
    );
  }

  const translated = known.filter((book) => !isEnglish(book));
  const languages = Array.from(
    groupBy(known, (book) => [book.originalLanguage!]),
    ([language, list]) => ({ language, books: list }),
  ).toSorted(
    (a, b) =>
      b.books.length - a.books.length || a.language.localeCompare(b.language),
  );
  const translators = Array.from(
    groupBy(
      books.filter((book) => book.translator),
      (book) => [book.translator!],
    ),
    ([translator, list]) => ({ translator, books: list }),
  ).toSorted((a, b) => b.books.length - a.books.length);

  return (
    <>
      <Facts
        facts={[
          [
            "Found In Translation",
            `${translated.length} · ${pct(translated.length, known.length)}%`,
          ],
          ["Languages", languages.length],
          ["Translated avg", `${avgOf(translated)}/5`],
          ["English avg", `${avgOf(known.filter(isEnglish))}/5`],
        ]}
      />

      <Section title="Original language" note="open a row for the list">
        <BarRows
          label="16ch"
          rows={languages.map((entry) => ({
            key: entry.language,
            label: entry.language,
            books: entry.books,
            muted: entry.language === "English",
          }))}
          extra={avgOf}
        />
      </Section>

      <Section title="Translators">
        {translators.length ? (
          <table className="nerd-table">
            <tbody>
              {translators.map((entry) => (
                <tr key={entry.translator}>
                  <td>{entry.translator}</td>
                  <td>
                    {entry.books.map((book, i) => (
                      <React.Fragment key={keyOf(book)}>
                        {i > 0 && ", "}
                        <BookLink book={book} />
                      </React.Fragment>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="nerd-placeholder-banner">
            <span className="nerd-placeholder-tag">needs data</span>
            <span>
              Add <code>&quot;translator&quot;</code> to the {translated.length}{" "}
              translated books. It depends on the edition you read, so
              there&apos;s no reliable source to scrape it from.
            </span>
          </div>
        )}
      </Section>
    </>
  );
}

const FORM_LABELS: Record<NonNullable<Book["form"]>, string> = {
  novel: "Novels",
  stories: "Short stories",
  nonfiction: "Nonfiction",
  graphic: "Graphic / comics",
  play: "Plays",
  poetry: "Poetry",
};

function GenreView({ books }: { books: Book[] }) {
  const withForm = books.filter((book) => book.form);
  const withGenres = books.filter((book) => book.genres?.length);
  if (!withForm.length && !withGenres.length) {
    return (
      <NeedsData
        pitch="Novels vs. story collections vs. nonfiction vs. comics vs. plays vs. poetry, plus the genres underneath."
        snippet={`"form": "stories",\n"genres": ["literary fiction", "satire"]`}
      />
    );
  }

  const forms = (Object.keys(FORM_LABELS) as NonNullable<Book["form"]>[])
    .map((form) => ({
      form,
      books: withForm.filter((book) => book.form === form),
    }))
    .filter((entry) => entry.books.length);
  const genres = Array.from(
    groupBy(withGenres, (book) => book.genres ?? []),
    ([genre, list]) => ({ genre, books: list }),
  ).toSorted(
    (a, b) => b.books.length - a.books.length || a.genre.localeCompare(b.genre),
  );
  const topForm = forms.toSorted((a, b) => b.books.length - a.books.length)[0];
  const bestForm = forms
    .filter((entry) => entry.books.length >= 2)
    .toSorted(
      (a, b) =>
        (average(ratingsOf(b.books)) ?? 0) - (average(ratingsOf(a.books)) ?? 0),
    )[0];

  return (
    <>
      <Facts
        facts={[
          [
            "Mostly",
            topForm
              ? `${FORM_LABELS[topForm.form]} · ${pct(topForm.books.length, withForm.length)}%`
              : "—",
          ],
          ["Genres", genres.length],
          [
            "Best rated form",
            bestForm
              ? `${FORM_LABELS[bestForm.form]} · ${avgOf(bestForm.books)}`
              : "—",
          ],
        ]}
      />

      <Section title="Form" note="open a row for the list · avg">
        <BarRows
          label="18ch"
          rows={forms.map((entry) => ({
            key: entry.form,
            label: FORM_LABELS[entry.form],
            books: entry.books,
          }))}
          extra={avgOf}
        />
      </Section>

      {genres.length > 0 && (
        <Section title="Genres" note="Hover for books">
          <ul className="nerd-tags">
            {genres.map((entry) => (
              <li
                key={entry.genre}
                title={entry.books.map((book) => book.title).join("\n")}
                className={
                  entry.books.length > 1 ? "nerd-tag-multi" : undefined
                }
              >
                {entry.genre}
                {entry.books.length > 1 && (
                  <span className="nerd-dim"> ×{entry.books.length}</span>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ *
 * The switcher
 * ------------------------------------------------------------------ */

export default function BookNerdViews({
  books,
  defaultView,
}: {
  books: Book[];
  defaultView: ReactNode;
}) {
  const [view, setView] = useState<ViewKey>("default");

  // Views are linkable: /blog/books#geography
  useEffect(() => {
    const fromHash = window.location.hash.slice(1);
    if (isViewKey(fromHash)) setView(fromHash);
  }, []);

  const choose = (next: ViewKey) => {
    setView(next);
    const url = next === "default" ? window.location.pathname : `#${next}`;
    window.history.replaceState(null, "", url);
  };

  return (
    <>
      <div className="nerd-switch">
        <label htmlFor="nerd-view">Stats for</label>
        <span className="nerd-select-wrap">
          <select
            id="nerd-view"
            value={view}
            onChange={(event) => choose(event.target.value as ViewKey)}
          >
            {(Object.keys(VIEWS) as ViewKey[]).map((key) => (
              <option key={key} value={key}>
                {VIEWS[key]}
              </option>
            ))}
          </select>
        </span>
        <span>Nerds</span>
      </div>

      <div className="nerd-view" key={view}>
        {view === "default" && defaultView}
        {view === "geography" && <GeographyView books={books} />}
        {view === "history" && <HistoryView books={books} />}
        {view === "critical" && <CriticalView books={books} />}
        {view === "seasonal" && <SeasonalView books={books} />}
        {view === "language" && <LanguageView books={books} />}
        {view === "genre" && <GenreView books={books} />}
      </div>
    </>
  );
}
