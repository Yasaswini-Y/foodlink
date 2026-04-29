"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "../context/AuthContext";

export default function RegisterPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: "Donor",
    contact: "",
    address: ""
  });
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [agreement, setAgreement] = useState(false);
  const router = useRouter();
  const { refreshUser } = useAuth();
  
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTimeout, setSearchTimeout] = useState<NodeJS.Timeout | null>(null);

  const searchLocation = async (query: string) => {
    if (query.length < 3) {
      setSuggestions([]);
      return;
    }

    setIsSearching(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5`, {
        headers: {
          'User-Agent': 'FoodLink-App'
        }
      });
      const data = await res.json();
      setSuggestions(data);
    } catch (err) {
      console.error("Location search failed", err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFormData({ ...formData, address: value });

    if (searchTimeout) clearTimeout(searchTimeout);
    
    const timeout = setTimeout(() => {
      searchLocation(value);
    }, 500);
    
    setSearchTimeout(timeout);
  };

  const selectSuggestion = (suggestion: any) => {
    setFormData({ ...formData, address: suggestion.display_name });
    setSuggestions([]);
  };
  
  const requiresProof = formData.role === "NGO" || formData.role === "Donor";

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    
    if (requiresProof && !proofFile) {
        setError(`${formData.role} must provide valid proof of registration / identity.`);
        return;
    }

    if (!agreement) {
        setError("You must take full responsibility for the quality and safety of your participation.");
        return;
    }

    // Password Validation: 8+ chars, 1 upper, 1 lower, 1 number, 1 special
    const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!strongPasswordRegex.test(formData.password)) {
        setError("Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, one number, and one special character.");
        return;
    }

    // Contact Validation: Only numbers
    const numericRegex = /^\d+$/;
    if (!numericRegex.test(formData.contact)) {
        setError("Contact number must contain only numbers.");
        return;
    }

    const data = new FormData();
    Object.entries(formData).forEach(([key, value]) => data.append(key, value));
    data.append("agreement", agreement.toString());
    if (proofFile) data.append("proof_file", proofFile);

    const res = await fetch("/api/auth/register", {
      method: "POST",
      body: data,
    });

    if (res.ok) {
        // Automatically login the user after successful registration
        const loginRes = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: formData.email, password: formData.password }),
        });
        
        if (!loginRes.ok) {
            const err = await loginRes.json();
            setError(err.error || "Auto-login failed. Please login manually.");
            return;
        }
        
        await refreshUser();
        router.push("/dashboard");
    } else {
      const d = await res.json();
      setError(d.error || "Registration failed");
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 'calc(100vh - 100px)', padding: '3rem 0' }}>
      <div className="card" style={{ width: '100%', maxWidth: '480px' }}>
        <h1 className="title" style={{ textAlign: 'center', marginBottom: '1rem' }}>Join FoodLink</h1>
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginBottom: '2.5rem' }}>Create your account to start redistributing food.</p>
        
        {error && (
          <div style={{ backgroundColor: 'rgba(244, 63, 94, 0.1)', color: 'var(--danger)', padding: '1rem', borderRadius: '1rem', marginBottom: '2rem', border: '1px solid rgba(244, 63, 94, 0.2)', fontSize: '0.95rem' }}>
            {error}
          </div>
        )}
        
        <form onSubmit={handleRegister} className="flex-column gap-1">
          <div className="input-group">
            <label>Name / Organization</label>
            <input 
              type="text" 
              className="input"
              value={formData.name} 
              onChange={e => setFormData({...formData, name: e.target.value})} 
              required 
              placeholder="Organization Name"
            />
          </div>
          <div className="input-group">
            <label>Email Address</label>
            <input 
              type="email" 
              className="input"
              value={formData.email} 
              onChange={e => setFormData({...formData, email: e.target.value})} 
              required 
              placeholder="email@example.com"
            />
          </div>

          <div className="input-group">
            <label>Password</label>
            <input 
              type="password" 
              className="input"
              value={formData.password} 
              onChange={e => setFormData({...formData, password: e.target.value})} 
              required 
              placeholder="••••••••"
              title="Must contain at least 8 characters, one uppercase, one lowercase, one number and one special character"
            />
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              Minimum 8 characters, with uppercase, lowercase, number, and special character.
            </p>
          </div>
          <div className="input-group">
            <label>Contact Number (Numbers only)</label>
            <input 
              type="text" 
              className="input"
              value={formData.contact} 
              onChange={e => setFormData({...formData, contact: e.target.value})} 
              required 
              placeholder="1234567890"
              pattern="\d+"
              title="Please enter only digits."
            />
          </div>

          <div className="input-group">
            <label>Address / Location</label>
            <div className="autocomplete-container">
              <input 
                type="text" 
                className="input"
                value={formData.address} 
                onChange={handleAddressChange} 
                required 
                placeholder="e.g. 123 Main St, New York"
                autoComplete="off"
              />
              {isSearching && (
                <div className="suggestions-list">
                  <div className="loading-suggestions">Searching locations...</div>
                </div>
              )}
              {!isSearching && suggestions.length > 0 && (
                <div className="suggestions-list">
                  {suggestions.map((s, i) => (
                    <div 
                      key={i} 
                      className="suggestion-item"
                      onClick={() => selectSuggestion(s)}
                    >
                      {s.display_name}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="input-group">
            <label>Account Role</label>
            <select 
              className="select"
              value={formData.role} 
              onChange={e => setFormData({...formData, role: e.target.value})} 
            >
              <option value="Donor">Donor (Providing Food)</option>
              <option value="NGO">NGO / Receiver (Managing Relief)</option>
              <option value="Volunteer">Volunteer (Logistics/Delivery)</option>
            </select>
          </div>

          {requiresProof && (
              <div style={{ padding: '1.5rem', background: 'rgba(99, 102, 241, 0.05)', borderRadius: '1.25rem', border: '1px dashed var(--secondary)', margin: '1rem 0' }}>
                  <label style={{ display: 'block', marginBottom: '0.75rem', fontWeight: '700', color: 'var(--secondary)' }}>
                      Identity / Registration Proof Required
                  </label>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                    Please upload an official ID or organization registration document (Photo only).
                  </p>
                  <input 
                    type="file" 
                    onChange={e => setProofFile(e.target.files ? e.target.files[0] : null)}
                    accept="image/*"
                    required
                    style={{ 
                      width: '100%', 
                      padding: '0.5rem', 
                      background: '#ffffff', 
                      borderRadius: '0.5rem',
                      border: '1px solid rgba(5, 150, 105, 0.2)',
                      color: 'var(--text-active)'
                    }}
                  />
                  {proofFile && <p style={{ color: 'var(--success)', marginTop: '0.75rem', fontWeight: 'bold' }}>✅ File ready for upload</p>}
              </div>
          )}

          <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start', padding: '1.25rem', background: 'rgba(245, 158, 11, 0.05)', borderRadius: '1rem', border: '1px solid rgba(245, 158, 11, 0.2)', margin: '1rem 0' }}>
            <input 
              type="checkbox" 
              id="agreement"
              checked={agreement}
              onChange={e => setAgreement(e.target.checked)}
              style={{ marginTop: '0.35rem', transform: 'scale(1.2)' }}
            />
            <label htmlFor="agreement" style={{ fontSize: '0.85rem', color: 'var(--warning)', cursor: 'pointer', lineHeight: '1.5' }}>
              <strong>Responsibility Agreement:</strong> I confirm that any food I provide is safe for consumption, I will disclose all allergens, and I take full responsibility for the quality of my participation.
            </label>
          </div>

          <button type="submit" className="btn btn-primary" style={{ height: '3.5rem', marginTop: '1rem', fontSize: '1.1rem' }}>
            Create Account
          </button>
        </form>
        
        <p style={{ marginTop: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          Already have an account? <Link href="/login" style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: '700' }}>Sign In</Link>
        </p>
      </div>
    </div>
  );
}
