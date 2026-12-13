import { describe, expect, it } from 'vitest'
import { errProps } from './a11y'

describe('errProps', () => {
  it('links an input to its error message only when there is one', () => {
    expect(errProps('email', 'Required')).toEqual({ id: 'email', 'aria-invalid': true, 'aria-describedby': 'email-error' })
    expect(errProps('email')).toEqual({ id: 'email', 'aria-invalid': undefined, 'aria-describedby': undefined })
  })
})
