import { Fragment } from "react";

/** Thai has its spaces between phrases and not between words, so that is where a line should end. */
export function Phrases({ text }: { text: string }) {
  return text.split(" ").map((phrase, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className="phrase">{phrase}</span>
    </Fragment>
  ));
}
