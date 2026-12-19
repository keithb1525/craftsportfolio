<template>
  <section class="contact" id="contact" aria-labelledby="contact-heading">
    <h2 id="contact-heading">{{ heading }}</h2>

    <!-- Closed: admin has turned the form off -->
    <p v-if="closed" class="contact-closed" role="status">{{ closedMessage }}</p>

    <template v-else>
      <p>{{ subtext }}</p>
      <form v-if="!formSent" class="contact-form" @submit.prevent="submitForm" novalidate>
        <label class="sr-only" :for="ids.name">Your name</label>
        <input :id="ids.name" v-model="form.name" type="text" placeholder="Your Name" autocomplete="name" maxlength="100" required :aria-invalid="bad('name')" :disabled="submitting" />

        <label class="sr-only" :for="ids.email">Your email</label>
        <input :id="ids.email" v-model="form.email" type="email" placeholder="Your Email" autocomplete="email" maxlength="254" required :aria-invalid="bad('email')" :disabled="submitting" />

        <label class="sr-only" :for="ids.subject">Subject</label>
        <input :id="ids.subject" v-model="form.subject" type="text" placeholder="Subject" maxlength="150" required :aria-invalid="bad('subject')" :disabled="submitting" />

        <label class="sr-only" :for="ids.message">Message</label>
        <textarea :id="ids.message" v-model="form.message" placeholder="Tell me about the piece you're interested in..." rows="5" maxlength="5000" required :aria-invalid="bad('message')" :disabled="submitting"></textarea>

        <!-- Honeypot: hidden from people and screen readers; bots tend to fill it -->
        <div class="hp" aria-hidden="true">
          <label :for="ids.website">Website</label>
          <input :id="ids.website" v-model="form.website" type="text" name="website" tabindex="-1" autocomplete="off" />
        </div>

        <div v-if="siteKey" ref="turnstileEl" class="turnstile"></div>

        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
        <button type="submit" :disabled="submitting">{{ submitting ? 'Sending…' : contactCopy.button || 'Send Message' }}</button>
      </form>
      <p v-else class="form-success" role="status">{{ contactCopy.successText || 'Thanks! Your message was received.' }}</p>
    </template>
  </section>
</template>

<script setup>
import { ref, useId, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { getContactStatus, submitContact } from '../api/contact.js'
import { pageText } from '../api/content.js'

const contactCopy = pageText('contact')
import { loadTurnstile } from '../utils/turnstile.js'

const props = defineProps({
  heading: { type: String, default: 'Get in Touch' },
  subtext: { type: String, default: 'Send a message and I\'ll get back to you soon.' },
  initialSubject: { type: String, default: '' },
})

// Unique ids so labels work even if the section appears more than once.
const uid = useId()
const ids = {
  name: `${uid}-name`,
  email: `${uid}-email`,
  subject: `${uid}-subject`,
  message: `${uid}-message`,
  website: `${uid}-website`,
}

const form = ref({ name: '', email: '', subject: props.initialSubject, message: '', website: '' })
const formSent = ref(false)
const submitting = ref(false)
const formError = ref(null)
const badFields = ref([])
const bad = f => (badFields.value.includes(f) ? 'true' : undefined)

// Open/closed status from the API.
const closed = ref(false)
const closedMessage = ref('')
const DEFAULT_CLOSED = "I'm not taking new requests right now. Please check back soon."

// Turnstile
const siteKey = ref(null)
const turnstileEl = ref(null)
const turnstileToken = ref('')
let widgetId = null

onMounted(async () => {
  const status = await getContactStatus()
  if (!status.open) {
    closed.value = true
    closedMessage.value = status.closedMessage || DEFAULT_CLOSED
    return
  }
  if (status.turnstileSiteKey) {
    siteKey.value = status.turnstileSiteKey
    await nextTick()
    try {
      const ts = await loadTurnstile()
      if (!turnstileEl.value) return // unmounted meanwhile
      widgetId = ts.render(turnstileEl.value, {
        sitekey: siteKey.value,
        theme: 'dark',
        callback: t => { turnstileToken.value = t },
        'expired-callback': () => { turnstileToken.value = '' },
        'error-callback': () => { turnstileToken.value = '' },
      })
    } catch {
      formError.value = "The spam check couldn't load. Please refresh the page and try again."
    }
  }
})

onBeforeUnmount(() => {
  if (widgetId !== null) window.turnstile?.remove(widgetId)
})

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate() {
  const f = form.value
  const missing = ['name', 'email', 'subject', 'message'].filter(k => !f[k].trim())
  if (missing.length) {
    badFields.value = missing
    return 'Please fill in every field.'
  }
  if (!EMAIL_RE.test(f.email.trim())) {
    badFields.value = ['email']
    return 'Please enter a valid email address.'
  }
  if (siteKey.value && !turnstileToken.value) return 'Please complete the spam check.'
  badFields.value = []
  return null
}

async function submitForm() {
  formError.value = validate()
  if (formError.value) return

  submitting.value = true
  try {
    const f = form.value
    await submitContact({
      name: f.name.trim(),
      email: f.email.trim(),
      subject: f.subject.trim(),
      message: f.message.trim(),
      website: f.website,
      turnstileToken: turnstileToken.value,
    })
    formSent.value = true
  } catch (err) {
    // Closed after the page loaded: switch to the closed message.
    if (err.status === 403 && err.closedMessage) {
      closed.value = true
      closedMessage.value = err.closedMessage
      return
    }
    badFields.value = err.fields ?? []
    formError.value = err.message
    // Turnstile tokens are single-use; get a fresh one for the retry.
    if (widgetId !== null) {
      turnstileToken.value = ''
      window.turnstile?.reset(widgetId)
    }
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.contact {
  position: relative;
  background:
    linear-gradient(rgba(30,58,95,0.85), rgba(15,45,74,0.92)) #1e3a5f;
  color: #f0f8ff;
  padding: 5rem 3rem;
  margin: 2rem var(--app-margin, 12vw) 3rem;
  border-radius: 20px;
  text-align: center;
}
.contact h2 {
  font-family: 'Playfair Display', serif;
  font-size: 2.2rem;
  font-weight: 400;
  margin-bottom: 0.5rem;
  color: inherit;
}
.contact > p {
  opacity: 0.85;
  margin-bottom: 2.5rem;
  font-style: italic;
}
.contact > p.contact-closed {
  opacity: 0.92;
  max-width: 540px;
  margin: 1rem auto 0;
}
.contact-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 540px;
  margin: 0 auto;
}
.contact-form input,
.contact-form textarea {
  padding: 0.9rem 1.2rem;
  border: none;
  border-radius: 50px;
  font-size: 1rem;
  font-family: 'Lato', sans-serif;
  background: rgba(253,248,242,0.2);
  color: #fdf8f2;
  backdrop-filter: blur(4px);
  outline: none;
  transition: background 0.25s, box-shadow 0.25s, transform 0.2s;
}
.contact-form textarea { border-radius: 20px; }
.contact-form input::placeholder,
.contact-form textarea::placeholder { color: rgba(253,248,242,0.65); }
.contact-form input:focus,
.contact-form textarea:focus {
  background: rgba(253,248,242,0.3);
  box-shadow: 0 0 0 3px rgba(46,134,171,0.4), 0 4px 16px rgba(14,116,144,0.2);
  transform: translateY(-1px);
}
.contact-form [aria-invalid="true"] {
  box-shadow: 0 0 0 2px #fca5a5;
}
.contact-form button {
  padding: 0.9rem;
  background: #2e86ab;
  color: #f0f8ff;
  border: none;
  font-family: 'Lato', sans-serif;
  font-size: 0.9rem;
  letter-spacing: 2px;
  text-transform: uppercase;
  cursor: pointer;
  border-radius: 50px;
  transition: background 0.2s, transform 0.2s, box-shadow 0.2s;
  box-shadow: 0 4px 16px rgba(14,116,144,0.4);
  position: relative;
  overflow: hidden;
}
.contact-form button::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(255,255,255,0.15);
  opacity: 0;
  transition: opacity 0.2s;
}
.contact-form button:hover { background: #0e7490; transform: translateY(-2px); box-shadow: 0 8px 24px rgba(14,116,144,0.5); }
.contact-form button:active::after { opacity: 1; }
.contact-form button:active { transform: translateY(0); }
.contact-form button:disabled { background: #1a5276; cursor: not-allowed; transform: none; }
.contact-form input:disabled,
.contact-form textarea:disabled { opacity: 0.6; cursor: not-allowed; }

/* Honeypot: off-screen rather than display:none, which some bots detect. */
.hp {
  position: absolute;
  left: -10000px;
  width: 1px;
  height: 1px;
  overflow: hidden;
}
.turnstile {
  display: flex;
  justify-content: center;
  min-height: 65px;
}

.form-error {
  color: #fca5a5;
  font-size: 0.9rem;
  font-style: italic;
  margin: 0;
}
.form-success {
  color: #fdf8f2;
  margin-top: 1rem;
  font-style: italic;
}
@media (max-width: 768px) {
  .contact { margin: 1rem; padding: 2.5rem 1.5rem; }
}
</style>
