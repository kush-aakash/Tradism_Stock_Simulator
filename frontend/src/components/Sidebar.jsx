import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './Sidebar.css';

const LINKS = [
  { to: '/', label: 'Dashboard', icon: '◆' },
  { to: '/markets', label: 'Markets', icon: '▤' },
  { to: '/trade', label: 'Trade', icon: '⇄' },
  { to: '/history', label: 'History', icon: '≡' },
];

export default function Sidebar() {
  const { user, logout } = useAuth();

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="sidebar-brand-mark">TS</span>
        <span className="sidebar-brand-name">TradeSimulator</span>
      </div>

      <nav className="sidebar-nav">
        {LINKS.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === '/'}
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
          >
            <span className="sidebar-icon">{link.icon}</span>
            {link.label}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-user">
          <div className="sidebar-avatar">{user?.username?.[0]?.toUpperCase()}</div>
          <div>
            <div className="sidebar-username">{user?.username}</div>
            <div className="sidebar-role">Paper trader</div>
          </div>
        </div>
        <button className="btn btn-ghost sidebar-logout" onClick={logout}>
          Log out
        </button>
      </div>
    </aside>
  );
}
