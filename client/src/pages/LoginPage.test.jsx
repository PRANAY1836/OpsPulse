import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage, { DEMO_CREDENTIALS } from './LoginPage.jsx';

// A fresh spy per test (see beforeEach). Reusing one spy across tests and calling
// mockReset/mockClear made Vitest 5 report an already-handled rejection as a failure.
let login;
vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({ user: null, login: (credentials) => login(credentials) }),
}));

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<h1>Dashboard home</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('<LoginPage /> demo account', () => {
  beforeEach(() => {
    login = vi.fn();
  });

  it('uses the seeded demo credentials', () => {
    expect(DEMO_CREDENTIALS).toEqual({ email: 'demo@opspulse.dev', password: 'Password123!' });
  });

  it('fills the form and logs in with one click', async () => {
    login.mockResolvedValue();
    renderLogin();

    await userEvent.click(screen.getByRole('button', { name: 'Use Demo Account' }));

    expect(login).toHaveBeenCalledWith(DEMO_CREDENTIALS);
    expect(login).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('heading', { name: 'Dashboard home' })).toBeInTheDocument();
  });

  it('shows the server error and stays on the page if the demo login fails', async () => {
    login.mockImplementation(async () => {
      throw { response: { data: { error: { message: 'Invalid email or password' } } } };
    });
    renderLogin();

    await userEvent.click(screen.getByRole('button', { name: 'Use Demo Account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.getByLabelText('Email')).toHaveValue(DEMO_CREDENTIALS.email);
    expect(screen.getByLabelText('Password')).toHaveValue(DEMO_CREDENTIALS.password);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Use Demo Account' })).toBeEnabled());
  });

  it('still validates a normal empty submit without calling the API', async () => {
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your email and password');
    expect(login).not.toHaveBeenCalled();
  });
});
