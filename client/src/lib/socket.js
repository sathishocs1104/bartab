import { io } from 'socket.io-client';

// Customers authenticate with the httpOnly cookie, staff with their JWT. One socket per page session.
export const connectCustomer = () => io({ withCredentials: true, transports: ['websocket', 'polling'] });
export const connectStaff = (token) => io({ auth: { token }, transports: ['websocket', 'polling'] });
