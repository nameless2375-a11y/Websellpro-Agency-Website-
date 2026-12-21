import React from 'react'
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ContactForm from '@/components/contact/ContactForm'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('@/lib/attribution', () => ({
  readAttribution: () => ({
    landingPage: '/contact',
    referrer: '',
    utmSource: '',
    utmMedium: '',
    utmCampaign: '',
  }),
}))

vi.mock('@/lib/enquiry', () => ({
  BUSINESS_CATEGORIES: ['Cafe or restaurant', 'Dental practice or clinic', 'Gym or fitness', 'Salon or spa', 'Real estate or interiors', 'Other'],
  SERVICES_REQUIRED: ['New website', 'Rebuild or rescue an existing site', 'Fixed-price local business site', 'Not sure yet'],
  BUDGET_OPTIONS: ['Under ₹10,000', '₹10,000–₹20,000', '₹20,000–₹35,000', '₹35,000+', 'Not sure yet'],
  newSubmissionId: () => 'WSP-TEST12345678',
}))

vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
  trackOnce: vi.fn(),
}))

global.fetch = vi.fn()

function fillBasics() {
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Asha Patel' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'asha@example.com' } })
  fireEvent.change(screen.getByLabelText('What does the site need to do?'), { target: { value: 'A five-page site for my cafe.' } })
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree that WebSellPro may use these details/i }))
}

function renderForm(props: { packageInterest?: string } = {}) {
  return render(
    <MemoryRouter>
      <ContactForm {...props} />
    </MemoryRouter>,
  )
}

describe('written enquiry separation', () => {
  afterEach(() => {
    vi.resetAllMocks()
    ;(global.fetch as Mock).mockReset()
  })

  it('keeps the payload keys and carries package/budget context only inside message', async () => {
    ;(global.fetch as Mock).mockResolvedValueOnce({ ok: true })
    renderForm({ packageInterest: 'Local Launch — ₹9,999' })
    fillBasics()
    fireEvent.change(screen.getByLabelText(/Budget range/i), { target: { value: 'Under ₹10,000' } })
    fireEvent.click(screen.getByText('Send message'))

    await waitFor(() => expect(screen.getByText('Sent')).toBeInTheDocument())

    const init = (global.fetch as Mock).mock.calls[0][1] as RequestInit
    const payload = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(Object.keys(payload).sort()).toEqual([
      'category', 'company', 'consent', 'elapsedMs', 'email', 'landingPage', 'message',
      'name', 'phone', 'referrer', 'service', 'submissionId', 'utmCampaign', 'utmMedium',
      'utmSource', 'website',
    ].sort())
    expect(String(payload.message)).toContain('Package interest: Local Launch — ₹9,999')
    expect(String(payload.message)).toContain('Budget: Under ₹10,000')
    expect(payload).not.toHaveProperty('package')
    expect(payload).not.toHaveProperty('budget')
  }, 15000)

  it('does not add context lines when package and budget are absent', async () => {
    ;(global.fetch as Mock).mockResolvedValueOnce({ ok: true })
    renderForm()
    fillBasics()
    fireEvent.click(screen.getByText('Send message'))

    await waitFor(() => expect(screen.getByText('Sent')).toBeInTheDocument())

    const init = (global.fetch as Mock).mock.calls[0][1] as RequestInit
    const payload = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(String(payload.message)).not.toContain('Package interest:')
    expect(String(payload.message)).not.toContain('Budget:')
  })

  it('shows a useful failure with no direct-contact destination', async () => {
    ;(global.fetch as Mock).mockResolvedValueOnce({ ok: false, status: 400 })
    renderForm()
    fillBasics()
    fireEvent.click(screen.getByText('Send message'))

    await waitFor(() => expect(screen.getByText(/Please check your details and message, then try again/i)).toBeInTheDocument())
    expect(document.querySelector('a[href^="wa.me"]')).toBeNull()
    expect(document.querySelector('a[href^="https://wa.me"]')).toBeNull()
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull()
    expect(document.querySelector('a[href^="tel:"]')).toBeNull()
  })
})
