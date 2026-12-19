import { createRouter, createWebHistory } from 'vue-router'
import site from './content/site.json'
import { craftItems, loadContent, pageText } from './api/content.js'
import WelcomePageApp from './pages/WelcomePageApp.vue'
import ShowcaseApp from './pages/ShowcaseApp.vue'
import ItemApp from './pages/ItemApp.vue'
import AboutApp from './pages/AboutApp.vue'
import FaqApp from './pages/FaqApp.vue'
import ContactPage from './pages/ContactPage.vue'
import NotFoundPage from './pages/NotFoundPage.vue'

const routes = [
  { path: '/', name: 'home', component: WelcomePageApp, meta: { title: 'Home' } },
  { path: '/showcase', name: 'showcase', component: ShowcaseApp, meta: { title: 'Showcase' } },
  { path: '/about', name: 'about', component: AboutApp, meta: { title: 'About' } },
  { path: '/faq', name: 'faq', component: FaqApp, meta: { title: 'FAQ' } },
  { path: '/contact', name: 'contact', component: ContactPage, meta: { title: 'Contact' } },
  {
    path: '/items/:slug',
    name: 'item',
    component: ItemApp,
    // Unknown item slugs go to the 404 page instead of rendering an empty item.
    beforeEnter: async to => (await loadContent(), craftItems.value.some(i => i.slug === to.params.slug) ? true : { name: 'not-found', params: { pathMatch: to.path.slice(1).split('/') } }),
    meta: { title: 'Item' },
  },
  // Admin panel: loaded on demand so visitors never download it, and kept out of
  // search engines. "bare" hides the public nav bar and footer.
  { path: '/admin', name: 'admin', component: () => import('./pages/AdminPage.vue'), meta: { title: 'Admin', noindex: true, bare: true } },

  // Old Drupal URLs (/node/N, /home, /form/contact) keep working.
  ...Object.entries(site.redirects ?? {}).map(([from, to]) => ({ path: from, redirect: to })),

  { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundPage, meta: { title: 'Page not found' } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    // Menu "Contact" links to /#contact; wait a tick so the section exists.
    if (to.hash) return new Promise(resolve => setTimeout(() => resolve({ el: to.hash, behavior: 'smooth' }), 50))
    return { top: 0 }
  },
})

router.afterEach(to => {
  function setTitle() {
    const header = pageText('site').value
    const name = header.name || header.brandLine
      ? [header.name || 'Pillow of Faith', header.brandLine || 'Crafts'].join(' ') : site.siteName
    const item = to.name === 'item' ? craftItems.value.find(i => i.slug === to.params.slug) : null
    const page = item?.title ?? to.meta.title
    document.title = page && to.name !== 'home' ? `${page} | ${name}` : name
  }
  setTitle()
  if (!to.meta.bare) void loadContent().then(() => {
    if (router.currentRoute.value.fullPath === to.fullPath) setTitle()
  })

  // Keep the admin panel out of search engines.
  let robots = document.querySelector('meta[name="robots"]')
  if (to.meta.noindex) {
    if (!robots) {
      robots = document.createElement('meta')
      robots.name = 'robots'
      document.head.appendChild(robots)
    }
    robots.content = 'noindex, nofollow'
  } else if (robots) {
    robots.remove()
  }
})

export default router
