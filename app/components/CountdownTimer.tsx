"use client";

import { useState, useEffect } from 'react';

interface CountdownTimerProps {
  expiryTime: string;
}

export default function CountdownTimer({ expiryTime }: CountdownTimerProps) {
  const [timeLeft, setTimeLeft] = useState<string>("");
  const [isUrgent, setIsUrgent] = useState<boolean>(false);

  useEffect(() => {
    const calculateTime = () => {
      const difference = +new Date(expiryTime) - +new Date();
      
      if (difference <= 0) {
        setTimeLeft("Expired");
        setIsUrgent(true);
        return;
      }

      const hours = Math.floor(difference / (1000 * 60 * 60));
      const minutes = Math.floor((difference / 1000 / 60) % 60);

      if (hours < 1) {
        setIsUrgent(true);
      } else {
        setIsUrgent(false);
      }

      if (hours > 24) {
        setTimeLeft(`${Math.floor(hours / 24)}d ${hours % 24}h remaining`);
      } else {
        setTimeLeft(`${hours}h ${minutes}m remaining`);
      }
    };

    calculateTime();
    const timer = setInterval(calculateTime, 60000); // Update every minute

    return () => clearInterval(timer);
  }, [expiryTime]);

  return (
    <div className={`countdown-timer ${isUrgent ? 'urgent' : ''}`} style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.4rem',
      padding: '0.25rem 0.6rem',
      borderRadius: '0.5rem',
      fontSize: '0.75rem',
      fontWeight: '700',
      background: isUrgent ? '#fee2e2' : '#f0fdf4',
      color: isUrgent ? '#b91c1c' : '#15803d',
      transition: 'all 0.3s ease'
    }}>
      <span role="img" aria-label="timer">{isUrgent ? '⚠️' : '🕒'}</span>
      {timeLeft}
    </div>
  );
}
