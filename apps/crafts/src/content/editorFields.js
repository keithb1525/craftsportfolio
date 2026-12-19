import home from './home.json'
import showcase from './showcase.json'
import about from './about.json'
import faq from './faq.json'
import site from './site.json'

export const labels = {
  site: 'Site header, footer & social links', home: 'Home', showcase: 'Showcase', about: 'About',
  faq: 'FAQ', contact: 'Contact form', item: 'Item page labels', missing: 'Page not found',
}

// Field definitions describe editable copy, not internal navigation, templates or auth behavior.
export const pageFields = {
  site: [
    ['name','Site name',100,'Pillow of Faith'], ['brandLine','Line beneath the site name',80,'Crafts'],
    ['ribbon','Top banner',100,'Handmade & personalized'], ['navShowcase','Showcase menu label',40,'Showcase'],
    ['navAbout','About menu label',40,'About'], ['navFaq','FAQ menu label',40,'FAQ'], ['navContact','Contact menu label',40,'Contact'],
    ['inquiryLabel','Header inquiry link',60,'Start an inquiry'], ['footerSlogan','Optional footer tagline',180,''],
    ['footerRights','Footer copyright line',180,'All rights reserved.'],
    ['instagram','Instagram profile URL',400,'','url'], ['facebook','Facebook profile URL',400,'','url'], ['pinterest','Pinterest profile URL',400,'','url'],
  ],
  home: [
    ['kicker','Hero eyebrow',90,'Made personal, made by hand'], ['title','Headline',120,'A little more meaningful.'],
    ['tagline','Introduction',250,'Personalized keepsakes for the people and moments worth celebrating.'],
    ['showcaseButton','Primary button',60,'Browse the showcase'], ['customButton','Inquiry link',60,'Tell us your idea'],
    ['heroCaption','Hero image caption',120,'Illustration · personalization example'],
    ['showcaseLabel','Featured section label',90,'The showcase'], ['showcaseHeading','Featured section heading',120,'Made to be given.'],
    ['showcaseAll','Link to all pieces',60,'See all pieces'],
    ['makerLabel','Maker section label',90,'The studio'], ['aboutHeading','Maker heading',120,'A personal touch.'],
    ['bio','Maker introduction',2400,'Pillow of Faith Crafts is a place to browse handmade pieces and start a conversation about something personal.'],
    ['contactHeading','Contact heading',120,home.contactHeading || 'Tell us your idea.'],
    ['contactSubtext','Contact introduction',400,home.contactSubtext || 'Have a piece in mind? Send a note to start the conversation.'],
  ],
  showcase: [
    ['kicker','Small heading',90,site.siteName], ['title','Title',120,showcase.title], ['intro','Introduction',500,showcase.intro],
    ['emptyText','Empty showcase message',250,'New pieces are coming soon.'],
    ['contactHeading','Contact heading',120,'Get in Touch'], ['contactSubtext','Contact introduction',400,"Send a message and I'll get back to you soon."],
  ],
  about: [
    ['title','Title',120,about.title], ['intro','Introduction',500,about.intro], ['storyLabel','Story section label',90,'The Artist'],
    ['storyHeading','Story heading',120,'My Story'], ['story','Story',3200,about.story],
    ['yearsLabel','First statistic label',60,'Years Creating'], ['yearsExperience','First statistic value',30,about.stats?.yearsExperience != null ? about.stats.yearsExperience + '+' : ''],
    ['piecesLabel','Second statistic label',60,'Pieces Made'], ['piecesMade','Second statistic value',30,about.stats?.piecesMade != null ? about.stats.piecesMade + '+' : ''],
    ['materialsCountLabel','Third statistic label',60,'Materials Used'], ['materialsCount','Third statistic value',30,about.stats?.materialsCount != null ? about.stats.materialsCount + '+' : ''],
    ['processLabel','Process section label',90,'Behind the Scenes'], ['processHeading','Process heading',120,'The Process'],
    ['materialsLabel','Materials section label',90,'What I Work With'], ['materialsHeading','Materials heading',120,'Materials & Mediums'],
    ['contactHeading','Contact heading',120,'Get in Touch'], ['contactSubtext','Contact introduction',400,"Send a message and I'll get back to you soon."],
  ],
  faq: [
    ['title','Title',120,faq.title], ['intro','Introduction',500,faq.intro || 'Common questions about custom crafts.'],
    ['emptyText','Message when there are no FAQs',250,'Have a question? Get in touch below.'],
    ['ctaHeading','Inquiry callout',120,'Still have questions?'], ['ctaButton','Inquiry button',60,'Get in Touch'],
    ['contactHeading','Contact heading',120,'Get in Touch'], ['contactSubtext','Contact introduction',400,"Send a message and I'll get back to you soon."],
  ],
  contact: [
    ['heading','Contact heading',120,'Get in Touch'], ['subtext','Introduction',500,'Interested in a piece or a commission? Send a message.'],
    ['button','Submit button',60,'Send Message'], ['successText','Confirmation after the form saves',250,'Thanks! Your message was received.'],
  ],
  item: [
    ['backLabel','Return link',60,'Back to showcase'], ['inquiryLabel','Inquiry button',60,'Ask about this piece'],
    ['emptyPhoto','Missing photo message',100,'No photo available'], ['priceLabel','Price label',40,'Price'],
    ['mediumLabel','Medium label',40,'Medium'], ['dimensionsLabel','Dimensions label',40,'Dimensions'],
  ],
  missing: [
    ['title','Title',120,'Page not found'], ['description','Description',400,'The page you’re looking for may have moved.'],
    ['homeButton','Home link',60,'Back to home'], ['showcaseButton','Showcase link',60,'Browse the showcase'],
  ],
}

export const pageImages = { site: 'Logo image', home: 'Homepage hero image', about: 'About banner image', faq: 'FAQ banner image' }
export const listDefaults = { faq: faq.items ?? [], materials: about.materials ?? [], process: about.processSteps ?? [] }
