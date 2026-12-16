# Automotive Chrome & Enamel 3D — Design System & AI Studio Spec

Use this document as a reference file or paste sections directly into **Google AI Studio System Instructions** to apply the **Skip The Shop L.L.C. Automotive Chrome & Cloisonné Enamel** aesthetic across your website UI, service badges, and future asset generations.

---

## 1. AI Studio System Prompt (For Image, Icon & Badge Generation)
Copy and paste this prompt block into AI Studio whenever you want to generate matching 3D service icons (e.g., oil filter, brake pad, battery, tire, mobile van, trust seals):

> **Style Directive (`@automotive_chrome_enamel_3d`):**
> Render the subject as a authentic, heavy-duty 3D automotive hood-ornament / cloisonné enamel crest isolated on a clean solid or transparent background. Combine die-cast polished silver chrome borders with poured, high-gloss baked automotive enamel fills.
> - **Metalwork & Trim:** Precision die-cast polished chrome and satin nickel (`#C0C5CE` to `#FFFFFF`) with rounded raised lip borders separating every color zone (cloisonné style), realistic studio softbox reflections, and crisp beveled edges.
> - **Primary Enamel Fills:** Deep high-gloss Candy Apple / Racing Red (`#C62026`), clean Porcelain Gloss White (`#F4F6F9`), and Midnight Automotive Navy (`#13294B`) with subtle liquid-clearcoat specular highlights curving across the surface.
> - **Typography & Relief:** Bold collegiate/slab-serif or industrial block lettering raised in 3D silver chrome or glossy red enamel, casting tight ambient-occlusion contact shadows onto the recessed porcelain baseplate.
> - **Lighting:** Bright showroom studio lighting from top-left, crisp white clearcoat reflection bands, smooth recessed drop-shadows inside metal channels, clean trustworthy American automotive heritage aesthetic.

---

## 2. Color Palette & Hex Tokens

| Role | Name | Hex | RGB | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Action / Brand** | Candy Apple Enamel | `#C62026` | `rgb(198, 32, 38)` | Primary CTA buttons ("Book Oil Change", "Call Now"), ribbon headers, active accents |
| **Primary Highlight** | Clearcoat Crimson | `#E53935` | `rgb(229, 57, 53)` | Top bevel gradient peaks on red buttons and badges |
| **Primary Shadow** | Deep Maroon Lip | `#8E1217` | `rgb(142, 18, 23)` | Bottom 3D lip/extrusion on buttons and banners |
| **Secondary Brand** | Automotive Navy | `#13294B` | `rgb(19, 41, 75)` | High-trust headers, navbar/footer base, subheadings ("Licensed & Insured"), icon fills |
| **Porcelain Surface** | Gloss Enamel White | `#F4F6F9` | `rgb(244, 246, 249)` | Main card interiors, recessed content panels, clean high-contrast reading areas |
| **Page Background** | Showroom Alabaster / Steel | `#E6E9EF` | `rgb(230, 233, 239)` | Subtle metallic-tinted page backdrop so white porcelain cards and chrome rims pop |
| **Chrome Trim** | Die-Cast Silver | `#B8BFC8` | `rgb(184, 191, 200)` | Multi-layered card borders, dividers, badge frames, metallic bevels |
| **Specular Peak** | Showroom Glint | `#FFFFFF` | `rgb(255, 255, 255)` | Crisp 1px clearcoat reflection lines and top rim highlights |

*(Note: If you prefer a **Dark Garage / Showroom Night Mode**, swap the main page background to `#0F1724` Deep Navy-Charcoal while keeping the Porcelain White `#F4F6F9` or Brushed Gunmetal cards framed in bright Chrome `#D8DEE9` and Racing Red `#C62026`.)*

---

## 3. Typography Pairing Recommendations
To match the stamped emblem lettering in the **Skip The Shop L.L.C.** logo, instruct AI Studio to load these Google Fonts:
* **Display / Headings / Ribbons:** `'Alfa Slab One'`, `'Graduate'`, or `'Roboto Slab'` (ExtraBold `800`, uppercase, tight tracking with subtle 3D text-shadow extrusion).
* **Subheadings & Trust Badges ("MOBILE OIL CHANGES", "LICENSED & INSURED"):** `'Oswald'` or `'Barlow Condensed'` (`700` Bold, uppercase, `0.06em` letter-spacing).
* **Body Copy & Pricing Details:** `'Inter'` or `'Plus Jakarta Sans'` (`400` / `600`) for clean mobile readability when customers are booking from a driveway or roadside.

---

## 4. Website UI & CSS Implementation Tokens
Drop these CSS variables and component classes into your website project (or have AI Studio apply them across your components) to replicate the 3D chrome trim and glossy baked-enamel depth:

```css
:root {
  /* Brand Enamel Colors */
  --enamel-red: #C62026;
  --enamel-red-bright: #E6393E;
  --enamel-red-deep: #8A1116;
  
  --enamel-navy: #13294B;
  --enamel-navy-deep: #0A182E;
  
  --enamel-porcelain: #F7F9FC;
  --bg-showroom: #E4E8F0;

  /* Chrome & Trim Colors */
  --chrome-light: #FFFFFF;
  --chrome-mid: #C4CBD4;
  --chrome-dark: #7E8794;
  --text-dark: #13294B;
  --text-muted: #4A5568;

  /* 3D Baked Enamel & Chrome Gradients */
  --gradient-chrome-bezel: linear-gradient(
    145deg,
    #FFFFFF 0%,
    #BCC3CE 32%,
    #7B8491 50%,
    #E2E6EC 78%,
    #9AA2AE 100%
  );

  --gradient-candy-red-enamel: linear-gradient(
    180deg,
    #F0474D 0%,
    #D32228 18%,
    #B5191F 82%,
    #7D0E13 100%
  );

  --gradient-navy-enamel: linear-gradient(
    180deg,
    #21406E 0%,
    #13294B 45%,
    #0B1930 100%
  );

  --gradient-porcelain-surface: linear-gradient(
    180deg,
    #FFFFFF 0%,
    #F2F5F9 70%,
    #E6EBF2 100%
  );

  /* 3D Embossed & Clearcoat Shadows */
  --shadow-chrome-card:
    0 12px 28px rgba(19, 41, 75, 0.16),
    0 3px 8px rgba(19, 41, 75, 0.10),
    inset 0 2px 1px rgba(255, 255, 255, 0.95),
    inset 0 -2px 3px rgba(126, 135, 148, 0.45);

  --shadow-enamel-recessed:
    inset 0 2px 5px rgba(19, 41, 75, 0.18),
    inset 0 -1px 1px rgba(255, 255, 255, 0.9);

  --shadow-red-cta:
    inset 0 2px 2px rgba(255, 255, 255, 0.55),
    inset 0 -3px 4px rgba(80, 5, 8, 0.6),
    0 6px 16px rgba(198, 32, 38, 0.35),
    0 2px 4px rgba(0, 0, 0, 0.25);
}

/* 3D Chrome-Framed Porcelain Card (Matches Shield Interior) */
.card-chrome-enamel {
  background: var(--gradient-porcelain-surface);
  border-radius: 16px;
  padding: 24px;
  position: relative;
  border: 3px solid transparent;
  background-clip: padding-box;
  box-shadow: var(--shadow-chrome-card);
}

/* Outer Die-Cast Chrome Rim + Navy Pin-Stripe Effect */
.card-chrome-enamel::before {
  content: "";
  position: absolute;
  inset: -4px;
  z-index: -1;
  border-radius: 19px;
  background: var(--gradient-chrome-bezel);
  box-shadow: 0 4px 12px rgba(19, 41, 75, 0.2);
}

/* Glossy Candy-Apple Enamel CTA Button (Matches "SKIP THE SHOP" Ribbon) */
.btn-enamel-red {
  background: var(--gradient-candy-red-enamel);
  color: #FFFFFF;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 14px 28px;
  border-radius: 10px;
  border: 2px solid #E2E7EE; /* Chrome lip */
  outline: 1px solid #8E97A4;
  box-shadow: var(--shadow-red-cta);
  text-shadow: 0 2px 2px rgba(90, 0, 0, 0.65);
  transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease;
  cursor: pointer;
}

.btn-enamel-red:hover {
  transform: translateY(-2px);
  filter: brightness(1.06);
  box-shadow:
    inset 0 2px 3px rgba(255, 255, 255, 0.75),
    inset 0 -3px 4px rgba(80, 5, 8, 0.6),
    0 10px 22px rgba(198, 32, 38, 0.48),
    0 3px 6px rgba(0, 0, 0, 0.28);
}

.btn-enamel-red:active {
  transform: translateY(1px);
}

/* Embossed Chrome-Trimmed Stamp Text */
.heading-embossed-red {
  color: var(--enamel-red);
  text-transform: uppercase;
  font-weight: 900;
  text-shadow:
    0 1px 0 #FFFFFF,
    0 2px 4px rgba(19, 41, 75, 0.22);
}

/* Navy Trust Pill ("Licensed & Insured" / Service Tags) */
.badge-navy-chrome {
  background: var(--gradient-navy-enamel);
  color: #FFFFFF;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 6px 16px;
  border-radius: 999px;
  border: 2px solid #D5DCE4;
  box-shadow:
    inset 0 1px 2px rgba(255, 255, 255, 0.4),
    0 3px 8px rgba(19, 41, 75, 0.25);
}
```

---

## 5. Ready-to-Paste AI Studio Website Refactor Prompt
Upload your website code, this `automotive_enamel_chrome_spec.md` file, and the **Skip The Shop L.L.C.** 3D crest logo into Google AI Studio, then run this prompt:

> *"Refactor and theme the entire website for **Skip The Shop L.L.C. (Mobile Oil Changes)** using the attached 3D logo and `automotive_enamel_chrome_spec.md` design system.*
> 1. *Place the 3D emblem prominently in the header/hero with a realistic drop shadow so it feels mounted onto the page like a real chrome automotive badge.*
> 2. *Style service pricing cards, booking forms, and customer review panels using the Porcelain Gloss White (`#F7F9FC`) surface with Die-Cast Silver Chrome bezels (`--gradient-chrome-bezel`) and subtle Automotive Navy (`#13294B`) and Racing Red (`#C62026`) pinstripe accents.*
> 3. *Convert primary CTAs (including click-to-call `(385) 333-8263` and 'Schedule Mobile Oil Change') into 3D Candy-Apple Red Enamel buttons framed with a polished chrome rim and glossy clearcoat highlight.*
> 4. *Use bold slab-serif/industrial condensed headings (`Roboto Slab` / `Oswald`) paired with crisp `Inter` body text, highlighting trust signals like 'Mobile Oil Changes — We Come To You' and 'Licensed & Insured' in embossed chrome-trimmed badges."*