import { Link } from "react-router-dom";
import { Img } from "../components/Img";
import { ButtonLink, Crumbs, Reveal } from "../components/ui";
import { useSite } from "../context/site";
import { useApi, useTitle } from "../lib/hooks";
import type { HomeData } from "../lib/types";
import { emphasise } from "./Home";
import "../styles/catalog.css";

const PROCESS = [
  { title: "Draw", text: "Every piece starts as a pencil sketch and an argument about pockets. We design around fabrics we can actually get, not the other way round." },
  { title: "Dye", text: "Our palette comes from the ground: forest, moss, clay, sand. Colours are chosen to fade well, because the tenth wash matters more than the first." },
  { title: "Cut", text: "We cut in small runs so nothing sits in a warehouse waiting for a markdown. When a size sells through, we cut again — or we do not." },
  { title: "Sew", text: "Partner workshops finish each garment by hand where it counts: buttonholes, hems, the inside seams nobody sees but you." },
];

export default function About() {
  useTitle("Our story");
  const { data } = useApi<HomeData>("/home");
  const { site } = useSite();
  const story = data?.story;
  const edits = site.collections.slice(0, 3);

  return (
    <div className="about">
      <header className="wrap about-hero">
        <Crumbs items={[{ label: "Home", to: "/" }, { label: "Our story" }]} />
        <p className="eyebrow">{story?.eyebrow || "The Cent Mira way"}</p>
        <h1 className="display display--xl about-hero__title">
          {story ? emphasise(story.headline) : <>Made slow. Worn hard. <em>Kept long.</em></>}
        </h1>
      </header>

      <section className="wrap about-intro">
        <Reveal className="about-intro__visual" clip>
          {story ? (
            <Img src={story.image_url} alt="" eager ratio="4 / 5" sizes="(min-width: 900px) 40vw, 92vw" />
          ) : (
            <div className="skeleton" style={{ aspectRatio: "4 / 5" }} />
          )}
        </Reveal>
        <div className="about-intro__copy">
          <Reveal>
            <p className="about-intro__lead">
              {story?.body ||
                "Everyday clothes should feel like they came from somewhere. Ours are cut in small runs, dyed in colours borrowed from the ground, and finished by people we know by name."}
            </p>
          </Reveal>
          <Reveal>
            <div className="prose">
              <p>
                Cent Mira is a small studio. We make shirts, trousers, knits and outerwear in a handful of earth colours, and we would rather make
                one good overshirt than five forgettable ones. Nothing here is designed to be thrown away next season.
              </p>
              <p>
                That means fewer drops, shorter runs and the occasional sold-out size. It also means clothes that soften, fade and settle into the
                shape of the person wearing them.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {story && story.points.length > 0 && (
        <section className="about-values" aria-labelledby="about-values-title">
          <div className="wrap">
            <h2 id="about-values-title" className="display display--l">
              What we <em>hold to</em>
            </h2>
            <ol className="about-values__list">
              {story.points.map((point, index) => (
                <Reveal as="li" key={point.title} delay={index * 100}>
                  <span className="about-values__no">{String(index + 1).padStart(2, "0")}</span>
                  <h3>{point.title}</h3>
                  <p>{point.text}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>
      )}

      <section className="wrap about-process" aria-labelledby="about-process-title">
        <div className="about-process__head">
          <p className="kicker">How a piece gets made</p>
          <h2 id="about-process-title" className="display display--l">
            Four slow <em>steps</em>
          </h2>
        </div>
        <ol className="about-process__steps">
          {PROCESS.map((step, index) => (
            <Reveal as="li" key={step.title} delay={index * 80}>
              <span className="about-process__no" aria-hidden="true">
                {index + 1}
              </span>
              <h3 className="display display--s">{step.title}</h3>
              <p>{step.text}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {edits.length > 0 && (
        <section className="wrap about-edits" aria-labelledby="about-edits-title">
          <h2 id="about-edits-title" className="display display--m">
            See it in the <em>clothes</em>
          </h2>
          <ul className="about-edits__grid">
            {edits.map((collection, index) => (
              <Reveal as="li" key={collection.id} delay={index * 90}>
                <Link to={`/collections/${collection.slug}`} className="about-edit">
                  <Img src={collection.image_url} alt="" ratio="3 / 4" arch={index === 1} sizes="(min-width: 900px) 30vw, 80vw" />
                  <span className="about-edit__name">{collection.name}</span>
                  {collection.tagline && <span className="muted">{collection.tagline}</span>}
                </Link>
              </Reveal>
            ))}
          </ul>
        </section>
      )}

      <section className="about-cta">
        <div className="wrap about-cta__inner">
          <h2 className="display display--l">
            Come and <em>look around.</em>
          </h2>
          <div className="cluster">
            <ButtonLink to="/shop" variant="light" size="lg">
              Shop everything
            </ButtonLink>
            <ButtonLink to="/help" variant="ghost-light" size="lg">
              Delivery &amp; help
            </ButtonLink>
          </div>
          {site.store.support_email && (
            <p className="about-cta__contact">
              Questions, wholesale or press: <a href={`mailto:${site.store.support_email}`}>{site.store.support_email}</a>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
