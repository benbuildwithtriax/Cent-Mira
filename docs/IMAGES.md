# Imagery

Cent Mira ships with a small library of fashion photographs so the store looks finished from the first run.

## Where images come from

- **Demo catalogue and editorial images** live in `app/seed/images/` and are served at `/media/seed/…`. They are bundled with the application, so they work offline and on any host. Each photo is stored as WebP at three widths (480, 960 and 1280 px); the storefront picks the right one with `srcset`.
- **Images uploaded in the admin** are validated, re-encoded to WebP at 480, 960 and 1600 px, and stored by the configured driver: `STORAGE_DRIVER=local` (files under `UPLOAD_DIR`, served at `/media/uploads/…`) or `STORAGE_DRIVER=cloudinary`. Only JPEG, PNG and WebP files up to 8 MB are accepted; the file is decoded and re-encoded, so anything that is not a real image is rejected.
- If an image fails to load, the storefront shows a branded placeholder instead of a broken icon.

## Brand photography and artwork

The real Cent Mira imagery lives in `frontend/public/brand/` and is served at `/brand/…`:

- `logo/wordmark.svg`, `logo/lockup.svg`, `logo/monogram.svg` are traced from the founder's logo artwork. They are drawn in `currentColor`, so the storefront colours them with CSS.
- `photos/` holds the campaign, lookbook, street and runway photographs supplied by Cent Mira, as WebP at 640, 1200 and 1800 px. `frontend/src/brandPhotos.ts` lists them, and the library below, with their alt text.
- `library/` holds the photographs chosen from the founder's 195-file drop, by category (editorial, campaign, studio, street, runway, craft, details, packaging, products), as WebP at 640, 1200 and 1800 px with a `manifest.json`. [PHOTOGRAPHY.md](PHOTOGRAPHY.md) records how they were chosen, what was done to each and where each is used.
- `og-image.jpg` is the picture shown when a page is shared.

These belong to Cent Mira. The homepage, About page, sign-in screens, footer and the two real pieces (`flask --app wsgi load-brand`) use them. The Unsplash photographs described below are only used by the demo catalogue (`flask --app wsgi seed`), which is for development.

## Licence (demo photographs)

Every bundled photograph was downloaded from [Unsplash](https://unsplash.com) and is used under the [Unsplash License](https://unsplash.com/license), which allows free commercial and non-commercial use without permission. Attribution is not required, but each photographer is credited below. The people shown are models in stock photographs; they have no connection to Cent Mira.

Replace these with your own product photography before trading: upload new images on each product in the admin, and change the homepage images under **Admin → Storefront**.

## Credits

| File | Photographer | Source |
| --- | --- | --- |
| `balloon-trouser-1` | Morgane Leisser | [M7Gzd66VrrU](https://unsplash.com/photos/M7Gzd66VrrU) |
| `balloon-trouser-2` | Morgane Leisser | [_ZGvkavajjQ](https://unsplash.com/photos/_ZGvkavajjQ) |
| `barrel-trouser-1` | Alexanderafan | [AGS5n2WE9zQ](https://unsplash.com/photos/AGS5n2WE9zQ) |
| `barrel-trouser-2` | Alexanderafan | [8f4vfkKxYrc](https://unsplash.com/photos/8f4vfkKxYrc) |
| `button-skirt-1` | The Aw Creative Digital Marketing | [yy2BPHT8U94](https://unsplash.com/photos/yy2BPHT8U94) |
| `camp-shirt-1` | Bùi Hoàng Long | [omVvQSr0rFw](https://unsplash.com/photos/omVvQSr0rFw) |
| `cardigan-1` | Ihor Rapita | [Mq8-LAnpaPg](https://unsplash.com/photos/Mq8-LAnpaPg) |
| `cardigan-2` | Ihor Rapita | [daxK3rjWHm0](https://unsplash.com/photos/daxK3rjWHm0) |
| `cardigan-3` | Ihor Rapita | [CI_-YYORKec](https://unsplash.com/photos/CI_-YYORKec) |
| `cargo-olive-1` | Josue Ladoo Pelegrin | [NoZ3joCmhYc](https://unsplash.com/photos/NoZ3joCmhYc) |
| `cargo-sand-1` | Brian Wangenheim | [joLi8vrlPG8](https://unsplash.com/photos/joLi8vrlPG8) |
| `cargo-sand-2` | Brian Wangenheim | [6QS5uGsFIn8](https://unsplash.com/photos/6QS5uGsFIn8) |
| `chino-1` | Janilson Furtado | [Ni-Oq5yojco](https://unsplash.com/photos/Ni-Oq5yojco) |
| `chore-jacket-1` | Shudipto Sarker | [iOPiPObLtDI](https://unsplash.com/photos/iOPiPObLtDI) |
| `chore-jacket-2` | Shudipto Sarker | [bxgDPhm0bZI](https://unsplash.com/photos/bxgDPhm0bZI) |
| `chore-jacket-3` | Shudipto Sarker | [IqK1FMxC9zY](https://unsplash.com/photos/IqK1FMxC9zY) |
| `column-maxi-1` | Malama Mushitu | [78TbQAPhVBA](https://unsplash.com/photos/78TbQAPhVBA) |
| `cropped-knit-1` | Brunxs | [7V9YalsQYA4](https://unsplash.com/photos/7V9YalsQYA4) |
| `denim-jacket-1` | Sammy Swae | [AY9w-EEYP1k](https://unsplash.com/photos/AY9w-EEYP1k) |
| `denim-jacket-2` | Sammy Swae | [BVb62HcmKUw](https://unsplash.com/photos/BVb62HcmKUw) |
| `editorial-field` | K Studios | [B3pTT5eRaNM](https://unsplash.com/photos/B3pTT5eRaNM) |
| `editorial-hero` | Kyle Kioko | [T4dwGdHlUUo](https://unsplash.com/photos/T4dwGdHlUUo) |
| `editorial-knit-stack` | Nataliya Melnychuk | [hfsCK8rG5gk](https://unsplash.com/photos/hfsCK8rG5gk) |
| `editorial-portrait` | Godfred Kwakye | [fOcFLNzGtd0](https://unsplash.com/photos/fOcFLNzGtd0) |
| `editorial-story` | Kyle Kioko | [03_TjxD5738](https://unsplash.com/photos/03_TjxD5738) |
| `fisherman-1` | Farrinni | [mjhGKBqCNnU](https://unsplash.com/photos/mjhGKBqCNnU) |
| `fisherman-2` | Yuliia Pakhomova | [g3AwbdZut70](https://unsplash.com/photos/g3AwbdZut70) |
| `hoodie-1` | Ali Saadat | [ikLELWYbyxk](https://unsplash.com/photos/ikLELWYbyxk) |
| `hoodie-2` | Joshua Díaz | [g4OU7exMnUY](https://unsplash.com/photos/g4OU7exMnUY) |
| `kaftan-1` | K Studios | [AvTDZd7bHn4](https://unsplash.com/photos/AvTDZd7bHn4) |
| `kaftan-2` | K Studios | [_JmAc_Yo5-8](https://unsplash.com/photos/_JmAc_Yo5-8) |
| `kaftan-3` | K Studios | [2TZf2zaWPzQ](https://unsplash.com/photos/2TZf2zaWPzQ) |
| `linen-shirt-1` | Ricardo Morales | [D_Y-BuWJvjw](https://unsplash.com/photos/D_Y-BuWJvjw) |
| `linen-shirt-2` | Tian Dayong | [S4f4apZd-hA](https://unsplash.com/photos/S4f4apZd-hA) |
| `lounge-trouser-1` | Ola Szkolda | [sOYqoWidOFU](https://unsplash.com/photos/sOYqoWidOFU) |
| `lounge-trouser-2` | Ola Szkolda | [5KT2AjziAO4](https://unsplash.com/photos/5KT2AjziAO4) |
| `lounge-trouser-3` | Ola Szkolda | [6lK9SFf3KP4](https://unsplash.com/photos/6lK9SFf3KP4) |
| `midi-dress-1` | Mehdi Lamaaffar | [ljPZFwIgF44](https://unsplash.com/photos/ljPZFwIgF44) |
| `midi-dress-2` | Mehdi Lamaaffar | [IckpXt5gKQw](https://unsplash.com/photos/IckpXt5gKQw) |
| `midi-dress-3` | Mehdi Lamaaffar | [IBNvXYRBjW8](https://unsplash.com/photos/IBNvXYRBjW8) |
| `pleated-trouser-1` | Sergey Sokolov | [8FruAR7J1Ow](https://unsplash.com/photos/8FruAR7J1Ow) |
| `pleated-trouser-2` | Sergey Sokolov | [J7k1iz__sHw](https://unsplash.com/photos/J7k1iz__sHw) |
| `prairie-mini-1` | Juan Pablo Lara | [05Wl3by3O3k](https://unsplash.com/photos/05Wl3by3O3k) |
| `shacket-1` | Let Hho | [dLPlPZt2vBc](https://unsplash.com/photos/dLPlPZt2vBc) |
| `shacket-2` | Russell Ferrer | [0evENPLSDjQ](https://unsplash.com/photos/0evENPLSDjQ) |
| `shore-cardigan-1` | Alessia Marusova | [KlkfFwXXbXc](https://unsplash.com/photos/KlkfFwXXbXc) |
| `shore-cardigan-2` | Asdrubal Luna | [A_hPa0Dcgpw](https://unsplash.com/photos/A_hPa0Dcgpw) |
| `smock-dress-1` | Gaf Clickz | [joGuJznSQvw](https://unsplash.com/photos/joGuJznSQvw) |
| `stripe-shirt-1` | Arlind Photography | [a6xsSPY66rY](https://unsplash.com/photos/a6xsSPY66rY) |
| `stripe-shirt-2` | Arlind Photography | [v3v44H2SPQ8](https://unsplash.com/photos/v3v44H2SPQ8) |
| `stripe-shirt-3` | Arlind Photography | [1ar9l8RmbXE](https://unsplash.com/photos/1ar9l8RmbXE) |
| `tee-cream-1` | Sage Atlas | [PyAsyRVZvVQ](https://unsplash.com/photos/PyAsyRVZvVQ) |
| `tee-olive-1` | Nedo Raw | [lPBbVHn3UTM](https://unsplash.com/photos/lPBbVHn3UTM) |
| `tee-olive-2` | Andres Jasso | [W6LN2CZwkCA](https://unsplash.com/photos/W6LN2CZwkCA) |
| `tiered-maxi-1` | Centre For Ageing Better | [wxLEHGeZKic](https://unsplash.com/photos/wxLEHGeZKic) |
| `tiered-maxi-2` | Centre For Ageing Better | [NlVD5EsPXhE](https://unsplash.com/photos/NlVD5EsPXhE) |
| `tote-clay-1` | Kelly Sikkema | [1Pgq9ZpIatI](https://unsplash.com/photos/1Pgq9ZpIatI) |
| `tote-sage-1` | Simona Sergi | [tF5SpqXONWI](https://unsplash.com/photos/tF5SpqXONWI) |
| `tote-sand-1` | Simply Mersah | [6Rh4vvSaiSg](https://unsplash.com/photos/6Rh4vvSaiSg) |
| `tote-sand-2` | Simply Mersah | [6WZtlK0Ez6w](https://unsplash.com/photos/6WZtlK0Ez6w) |
| `trucker-1` | Kazi Mizan | [X2xX4HDuQNY](https://unsplash.com/photos/X2xX4HDuQNY) |
| `trucker-2` | Kazi Mizan | [VaLWYLnKehI](https://unsplash.com/photos/VaLWYLnKehI) |
| `trucker-3` | Kazi Mizan | [U7kQWiOVhkc](https://unsplash.com/photos/U7kQWiOVhkc) |
| `waffle-knit-1` | Good Faces | [oFOex6VySOM](https://unsplash.com/photos/oFOex6VySOM) |
| `waffle-knit-2` | Good Faces | [VjE0Lt9Ix_8](https://unsplash.com/photos/VjE0Lt9Ix_8) |
| `work-jacket-1` | Albert Luphahla | [Na2Fwid24G8](https://unsplash.com/photos/Na2Fwid24G8) |
| `work-jacket-2` | Albert Luphahla | [hbAqxeZr2rg](https://unsplash.com/photos/hbAqxeZr2rg) |
