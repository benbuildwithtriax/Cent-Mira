import { photo } from "../brandPhotos";
import { Img } from "../components/Img";
import { ButtonLink } from "../components/ui";
import { useTitle } from "../lib/hooks";

export default function NotFound() {
  useTitle("Page not found");
  return (
    <section className="wrap section notfound">
      <div className="notfound__visual">
        <Img image={photo("walking-away-mono")} alt="" arch ratio="4 / 5" sizes="240px" />
        <p className="notfound__code" aria-hidden="true">
          4<em>0</em>4
        </p>
      </div>
      <h1 className="display display--m">This page has wandered off.</h1>
      <p className="lede">The link may be old, or the piece may have moved on. The collection is still right here.</p>
      <div className="cluster" style={{ justifyContent: "center", marginTop: "2rem" }}>
        <ButtonLink to="/shop">Shop everything</ButtonLink>
        <ButtonLink to="/" variant="ghost">
          Back home
        </ButtonLink>
      </div>
    </section>
  );
}
