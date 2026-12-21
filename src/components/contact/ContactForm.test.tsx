import React from 'react'
import { describe, it, expect, afterEach, vi, type Mock } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ContactForm from '@/components/contact/ContactForm'
import { track, trackOnce } from '@/lib/analytics'

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}))

// Mock lib/attribution
vi.mock('@/lib/attribution', () => ({
  readAttribution: () => ({
    landingPage: '/',
    referrer: '',
    utmSource: '',
    utmMedium: '',
    utmCampaign: '',
  }),
}))

// Mock lib/enquiry
vi.mock('@/lib/enquiry', () => ({
  BUSINESS_CATEGORIES: ['Cafe or restaurant', 'Dental practice or clinic', 'Gym or fitness', 'Salon or spa', 'Real estate or interiors', 'Other'],
  SERVICES_REQUIRED: ['New website', 'Rebuild or rescue an existing site', 'Fixed-price local business site', 'Not sure yet'],
  BUDGET_OPTIONS: ['Under ₹10,000', '₹10,000–₹20,000', '₹20,000–₹35,000', '₹35,000+', 'Not sure yet'],
  newSubmissionId: () => 'WSP-TEST12345678',
}))

// Mock lib/analytics
vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
  trackOnce: vi.fn(),
}))

// Mock fetch
global.fetch = vi.fn()

const renderForm = () => {
  return render(
    <MemoryRouter>
      <ContactForm />
    </MemoryRouter>
  )
}

describe('ContactForm', () => {
  afterEach(() => {
    vi.resetAllMocks()
    ;(global.fetch as Mock).mockReset()
  })

  describe('contact_form_start event', () => {
    it('fires contact_form_start on first form focus', async () => {
      renderForm()

      const nameInput = screen.getByLabelText('Your name')
      fireEvent.focus(nameInput)

      await waitFor(() => {
        expect(trackOnce).toHaveBeenCalledWith('contact-form-start', 'contact_form_start')
      })
    })

    it('fires contact_form_start on each form focus (mock does not deduplicate)', async () => {
      renderForm()

      const nameInput = screen.getByLabelText('Your name')
      const emailInput = screen.getByLabelText('Email')

      fireEvent.focus(nameInput)
      fireEvent.focus(emailInput)
      fireEvent.focus(nameInput) // Focus again

      await waitFor(() => {
        expect(trackOnce).toHaveBeenCalledTimes(3)
      })
    })
  })

  describe('generate_lead event', () => {
    it('fires generate_lead only after confirmed successful submission', async () => {
      ;(global.fetch as Mock).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ ok: true, id: 'WSP-TEST12345678' }),
      })

      renderForm()

      fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'John Doe' } })
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'john@example.com' } })
      fireEvent.change(screen.getByLabelText(/What does the site need to do/i), { target: { value: 'I need a website for my business.' } })
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details to reply to this enquiry/i }))

      fireEvent.click(screen.getByText('Send message'))

      await waitFor(() => {
        expect(screen.getByText('Sent')).toBeInTheDocument()
      })

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('generate_lead')
        expect(track).not.toHaveBeenCalledWith('contact_form_submit')
      })
    })

    it('does NOT fire generate_lead when submission fails', async () => {
      // 500 is not transient, but mock 3 times to ensure fallback shows
      ;(global.fetch as Mock)
        .mockResolvedValueOnce({ ok: false, status: 500 })
        .mockResolvedValueOnce({ ok: false, status: 500 })
        .mockResolvedValueOnce({ ok: false, status: 500 })

      renderForm()

      fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'John Doe' } })
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'john@example.com' } })
      fireEvent.change(screen.getByLabelText('What does the site need to do?'), { target: { value: 'I need a website.' } })
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details to reply to this enquiry/i }))

      fireEvent.click(screen.getByText('Send message'))

      await waitFor(() => {
        expect(screen.getByText(/The form couldn['’]t deliver your message just now/i)).toBeInTheDocument()
      }, { timeout: 10000 })

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('contact_form_fail', { reason: '500' })
      })

      expect(track).not.toHaveBeenCalledWith('generate_lead')
    }, 15000)

    it('does NOT fire generate_lead on network error', async () => {
      // Component retries 3 times for network errors (1200ms + 2400ms + 3600ms = 7200ms)
      ;(global.fetch as Mock)
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Network error'))

      renderForm()

      fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'John Doe' } })
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'john@example.com' } })
      fireEvent.change(screen.getByLabelText('What does the site need to do?'), { target: { value: 'I need a website.' } })
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details to reply to this enquiry/i }))

      fireEvent.click(screen.getByText('Send message'))

      await waitFor(() => {
        expect(screen.getByText(/The form couldn['’]t deliver your message just now/i)).toBeInTheDocument()
      }, { timeout: 15000 })

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('contact_form_fail', { reason: 'network' })
      })

      expect(track).not.toHaveBeenCalledWith('generate_lead')
    }, 20000)

    it('does NOT fire generate_lead on validation error (400)', async () => {
      // 400 is not transient - component breaks after first attempt
      ;(global.fetch as Mock).mockResolvedValueOnce({ ok: false, status: 400 })

      renderForm()

      fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'John Doe' } })
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'john@example.com' } })
      fireEvent.change(screen.getByLabelText('What does the site need to do?'), { target: { value: 'I need a website.' } })
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details to reply to this enquiry/i }))

      fireEvent.click(screen.getByText('Send message'))

      // Component shows specific message for 400
      await waitFor(() => {
        expect(screen.getByText(/Please check your details and message, then try again/i)).toBeInTheDocument()
      }, { timeout: 5000 })

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('contact_form_fail', { reason: '400' })
      })

      expect(track).not.toHaveBeenCalledWith('generate_lead')
    }, 10000)

    it('does NOT fire generate_lead on rate limit (429)', async () => {
      ;(global.fetch as Mock).mockResolvedValueOnce({
        ok: false,
        status: 429,
      })

      renderForm()

      fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'John Doe' } })
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'john@example.com' } })
      fireEvent.change(screen.getByLabelText('What does the site need to do?'), { target: { value: 'I need a website.' } })
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details to reply to this enquiry/i }))

      fireEvent.click(screen.getByText('Send message'))

      await waitFor(() => {
        expect(screen.getByText(/paused for a few minutes/)).toBeInTheDocument()
      })

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('contact_form_fail', { reason: '429' })
      })

      expect(track).not.toHaveBeenCalledWith('generate_lead')
    })

    it.each([
      ['rejected_schema', 'rejected_schema'],
      ['rejected_invalid', 'rejected_invalid'],
      ['rejected_unauthorized', 'rejected_unauthorized'],
    ])('does NOT retry on %s (deterministic 502)', async (_label, code) => {
      ;(global.fetch as Mock).mockResolvedValueOnce({
        ok: false,
        status: 502,
        json: () => Promise.resolve({ error: 'delivery_failed', code }),
      })

      renderForm()

      fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'John Doe' } })
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'john@example.com' } })
      fireEvent.change(screen.getByLabelText(/What does the site need to do/i), { target: { value: 'I need a website.' } })
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details to reply to this enquiry/i }))

      fireEvent.click(screen.getByText('Send message'))

      await waitFor(() => {
        expect(screen.getByText(/The form couldn['’]t deliver your message just now/i)).toBeInTheDocument()
      }, { timeout: 5000 })

      // Deterministic failures are not retried: exactly one fetch call.
      expect(global.fetch).toHaveBeenCalledTimes(1)
      expect(track).toHaveBeenCalledWith('contact_form_fail', { reason: '502' })
      expect(track).not.toHaveBeenCalledWith('generate_lead')
    }, 10000)

    it('retries on transient upstream failure then stops at the retry limit', async () => {
      ;(global.fetch as Mock)
        .mockResolvedValueOnce({
          ok: false,
          status: 502,
          json: () => Promise.resolve({ error: 'delivery_failed', code: 'http_500' }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 502,
          json: () => Promise.resolve({ error: 'delivery_failed', code: 'http_500' }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 502,
          json: () => Promise.resolve({ error: 'delivery_failed', code: 'http_500' }),
        })

      renderForm()

      fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'John Doe' } })
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'john@example.com' } })
      fireEvent.change(screen.getByLabelText(/What does the site need to do/i), { target: { value: 'I need a website.' } })
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details to reply to this enquiry/i }))

      fireEvent.click(screen.getByText('Send message'))

      await waitFor(() => {
        expect(screen.getByText(/The form couldn['’]t deliver your message just now/i)).toBeInTheDocument()
      }, { timeout: 15000 })

      // ATTEMPTS = 3 total calls with bounded backoff between them.
      expect(global.fetch).toHaveBeenCalledTimes(3)
      expect(track).toHaveBeenCalledWith('contact_form_fail', { reason: '502' })
      expect(track).not.toHaveBeenCalledWith('generate_lead')
    }, 20000)

    it('sends the same submissionId across retries (idempotency preserved)', async () => {
      const ids: string[] = []
      ;(global.fetch as Mock).mockImplementation(async (_input: unknown, init: RequestInit) => {
        const body = JSON.parse(String(init?.body))
        ids.push(body.submissionId)
        return {
          ok: false,
          status: 502,
          json: () => Promise.resolve({ error: 'delivery_failed', code: 'http_500' }),
        }
      })

      renderForm()

      fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'John Doe' } })
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'john@example.com' } })
      fireEvent.change(screen.getByLabelText(/What does the site need to do/i), { target: { value: 'I need a website.' } })
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details to reply to this enquiry/i }))

      fireEvent.click(screen.getByText('Send message'))

      await waitFor(() => {
        expect(screen.getByText(/The form couldn['’]t deliver your message just now/i)).toBeInTheDocument()
      }, { timeout: 15000 })

      expect(ids).toHaveLength(3)
      expect(ids[0]).toBe(ids[1])
      expect(ids[1]).toBe(ids[2])
      expect(track).not.toHaveBeenCalledWith('generate_lead')
    }, 20000)

    it('preserves form values after a failed submission', async () => {
      ;(global.fetch as Mock).mockResolvedValueOnce({
        ok: false,
        status: 502,
        json: () => Promise.resolve({ error: 'delivery_failed', code: 'rejected_schema' }),
      })

      renderForm()

      fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'John Doe' } })
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'john@example.com' } })
      fireEvent.change(screen.getByLabelText(/What does the site need to do/i), { target: { value: 'I need a website.' } })
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details to reply to this enquiry/i }))

      fireEvent.click(screen.getByText('Send message'))

      await waitFor(() => {
        expect(screen.getByText(/The form couldn['’]t deliver your message just now/i)).toBeInTheDocument()
      }, { timeout: 5000 })

      expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('John Doe')
      expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('john@example.com')
      expect((screen.getByLabelText(/What does the site need to do/i) as HTMLTextAreaElement).value).toBe('I need a website.')
    })
  })

  describe('No personal information in analytics payloads', () => {
    it('track calls for form events do not include personal data', async () => {
      ;(global.fetch as Mock).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ ok: true, id: 'WSP-TEST12345678' }),
      })

      renderForm()

      fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'John Doe' } })
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'john@example.com' } })
      fireEvent.change(screen.getByLabelText(/Phone number/i), { target: { value: '+1234567890' } })
      fireEvent.change(screen.getByLabelText(/Business name/i), { target: { value: 'Acme Corp' } })
      fireEvent.change(screen.getByLabelText(/What does the site need to do/i), { target: { value: 'I need a website for my business.' } })
      fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details to reply to this enquiry/i }))

      fireEvent.click(screen.getByText('Send message'))

      await waitFor(() => {
        expect(screen.getByText('Sent')).toBeInTheDocument()
      })

      const trackCalls = (track as Mock).mock.calls
      for (const call of trackCalls) {
        const [, params] = call
        if (params && typeof params === 'object') {
          expect(params).not.toHaveProperty('name')
          expect(params).not.toHaveProperty('email')
          expect(params).not.toHaveProperty('phone')
          expect(params).not.toHaveProperty('message')
          expect(params).not.toHaveProperty('company')
        }
      }
    })
  })
})