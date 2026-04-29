"use client";

import { useAuth } from "../context/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";

const MapComponent = dynamic(() => import("../components/MapComponent"), { 
    ssr: false,
    loading: () => <div style={{ height: '300px', background: '#f3f4f6', borderRadius: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading logistics map...</div>
});

import CountdownTimer from "../components/CountdownTimer";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";

const CATEGORIES = ["Food", "Clothes", "Money", "Medical Supplies", "Others"];

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [donations, setDonations] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'Active' | 'History' | 'Inventory'>('Active');
  const [selectedFilter, setSelectedFilter] = useState("All");
  const [formCategory, setFormCategory] = useState("Food");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pickupAddress, setPickupAddress] = useState("");
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTimeout, setSearchTimeout] = useState<NodeJS.Timeout | null>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileData, setProfileData] = useState({
    operating_hours: { open: '09:00', close: '17:00' },
    capacity: 20,
    vehicle_type: 'Bicycle'
  });

  useEffect(() => {
    if (user) {
      setProfileData({
        operating_hours: user.operating_hours ? JSON.parse(user.operating_hours) : { open: '09:00', close: '17:00' },
        capacity: user.capacity || 20,
        vehicle_type: user.vehicle_type || 'Bicycle'
      });
    }
  }, [user]);

  useEffect(() => {
    if (user && !pickupAddress) {
      setPickupAddress(user.address);
    }
  }, [user]);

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
    setPickupAddress(value);

    if (searchTimeout) clearTimeout(searchTimeout);
    
    const timeout = setTimeout(() => {
      searchLocation(value);
    }, 500);
    
    setSearchTimeout(timeout);
  };

  const selectSuggestion = (suggestion: any) => {
    setPickupAddress(suggestion.display_name);
    setSuggestions([]);
  };

  const isGarbageInput = (text: string) => {
    if (!text || text.trim().length < 3) return true;
    // Check if it has at least some letters or numbers
    if (!/[a-zA-Z0-9]/.test(text)) return true;
    // Check for excessive repetition (e.g. "aaaaa")
    if (/(.)\1{4,}/.test(text)) return true;
    return false;
  };

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    } else if (user) {
      fetchDonations();
      fetchNotifications();
      if (user.role === 'Admin') {
        fetchAllUsers();
        setActiveTab('Admin');
      }
    }
  }, [loading, user, router, selectedFilter]);

  // Polling for approval status if not approved
  useEffect(() => {
    if (user && !user.is_approved) {
      const interval = setInterval(() => {
        refreshUser();
      }, 10000); // Check every 10s
      return () => clearInterval(interval);
    }
  }, [user]);

  const fetchAllUsers = async () => {
    const res = await fetch('/api/admin/users');
    const data = await res.json();
    setAllUsers(data || []);
  };

  const fetchNotifications = async () => {
    if (!user) return;
    const res = await fetch(`/api/notifications?userId=${user.id}`);
    const data = await res.json();
    setNotifications(data || []);
  };

  const markNotificationRead = async (id: number) => {
    await fetch('/api/notifications', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notificationId: id })
    });
    fetchNotifications();
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    await fetch('/api/auth/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...profileData, userId: user.id })
    });
    // In a real app, you'd update the global user context here
    setShowProfileModal(false);
    alert("Profile updated!");
  };

  const fetchDonations = async () => {
    const url = selectedFilter === "All" ? "/api/donations" : `/api/donations?category=${selectedFilter}`;
    const res = await fetch(url);
    const data = await res.json();
    setDonations(data || []);
  };

  const activeDonations = donations
    .filter(d => {
      if (activeTab !== 'Active') return false;
      // For Volunteers: only show what they can pick up or are currently doing
      if (user?.role === 'Volunteer') {
        return ['Accepted', 'In Progress', 'In Transit'].includes(d.status);
      }
      // For NGOs: show pending items and items they need to 'Complete' (Delivered)
      if (user?.role === 'NGO' || user?.role === 'Receiver') {
        return ['Pending', 'Delivered'].includes(d.status);
      }
      // For Donors: show their pending/active items
      return ['Pending', 'Accepted', 'In Progress', 'In Transit', 'Delivered'].includes(d.status);
    })
    .sort((a, b) => {
      if (a.category === 'Food' && b.category === 'Food') {
        return new Date(a.expiry_time).getTime() - new Date(b.expiry_time).getTime();
      }
      if (a.category === 'Food') return -1;
      if (b.category === 'Food') return 1;
      return 0;
    });
    
  const historyDonations = donations.filter(d => d.status === 'Completed' || d.status === 'Expired' || d.status === 'Cancelled');
  const inventoryDonations = donations.filter(d => d.status === 'Completed' && (d.receiver_id === user?.id || user?.role === 'Admin'));
  
  const displayedDonations = 
    activeTab === 'Active' ? activeDonations : 
    activeTab === 'History' ? historyDonations : 
    inventoryDonations;

  const handleCreateDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);
    
    const form = e.target as HTMLFormElement;
    const fd = new FormData(form);

    const title = fd.get("food_type") as string;
    const description = fd.get("description") as string;
    const quantity = parseFloat(fd.get("quantity") as string);
    const amount = parseFloat(fd.get("amount") as string);
    const expiry = fd.get("expiry") as string;

    // Strict Multi-Category Validation
    if (isGarbageInput(title)) {
      setFormError("Please enter a valid, meaningful title.");
      return;
    }
    if (isGarbageInput(description)) {
      setFormError("Please provide a more detailed description.");
      return;
    }

    if (formCategory === 'Food' || formCategory === 'Medical Supplies') {
      if (expiry) {
        const expiryDate = new Date(expiry);
        if (expiryDate <= new Date()) {
          setFormError(`Expiry for ${formCategory} must be a future date.`);
          return;
        }
      } else {
        setFormError("Expiry date is mandatory.");
        return;
      }

      if (isNaN(quantity) || quantity <= 0) {
        setFormError("Quantity must be a positive number greater than 0.");
        return;
      }
    }

    if (formCategory === 'Money') {
      if (isNaN(amount) || amount <= 0) {
        setFormError("Donation amount must be greater than 0.");
        return;
      }
    }

    setIsSubmitting(true);
    
    fd.append("donor_id", user.id.toString());
    fd.append("pickup_lat", "40.7128");
    fd.append("pickup_lng", "-74.0060");

    try {
      const res = await fetch("/api/donations", {
        method: "POST",
        body: fd,
      });

      if (res.ok) {
          fetchDonations();
          form.reset();
          alert("Donation broadcasted successfully!");
      } else {
          const err = await res.json();
          setFormError(err.error || "Failed to post donation");
      }
    } catch (error) {
      setFormError("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAcceptDonation = async (id: number) => {
    if (!user) return;
    await fetch("/api/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        donation_id: id,
        receiver_id: user.id,
      }),
    });
    fetchDonations();
  };

  const getCategoryColor = (cat: string) => {
    switch (cat) {
      case 'Food': return '#10b981';
      case 'Clothes': return '#3b82f6';
      case 'Money': return '#f59e0b';
      case 'Medical Supplies': return '#ef4444';
      default: return '#6b7280';
    }
  };

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '80vh' }}>
      <div className="flex-column align-center gap-1">
        <div className="loader"></div>
        <p style={{ color: 'var(--primary)', fontWeight: '600' }}>Preparing your humanitarian dashboard...</p>
      </div>
    </div>
  );
  
  if (!user) return null;

  return (
    <div className="dashboard-container">
      {/* Premium Header */}
      <header className="dashboard-header">
        <div className="header-content">
          <div>
            <h1 className="welcome-text">
              Welcome, <span className="text-primary">{user.name.split(' ')[0]}</span>
            </h1>
            <p className="subtitle">Together, we're making a difference in the community.</p>
          </div>
          <div className="user-profile-badge">
            <div className="role-indicator">
              <span className="dot"></span>
              {user.role === 'NGO' || user.role === 'Receiver' ? 'NGO / Receiver' : user.role}
            </div>
            <div className="user-info">
              <div className="notification-wrapper">
                <button 
                  className="notification-bell" 
                  onClick={() => setShowNotifications(!showNotifications)}
                >
                  🔔
                  {notifications.filter(n => !n.is_read).length > 0 && (
                    <span className="notification-count">{notifications.filter(n => !n.is_read).length}</span>
                  )}
                </button>
                <AnimatePresence>
                  {showNotifications && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="notification-dropdown"
                    >
                      <div className="dropdown-header">
                        <h3>Notifications</h3>
                      </div>
                      <div className="dropdown-list">
                        {notifications.length === 0 && <div className="p-4 text-center text-sm text-gray-500">No notifications</div>}
                        {notifications.map(n => (
                          <div 
                            key={n.id} 
                            className={`notification-item ${n.is_read ? 'read' : 'unread'}`}
                            onClick={() => markNotificationRead(n.id)}
                          >
                            <p>{n.message}</p>
                            <span className="notification-time">{new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <span className="user-email">{user.email}</span>
              <button 
                className="btn btn-outline" 
                style={{ marginLeft: '1rem', padding: '0.4rem 0.8rem', fontSize: '0.75rem' }}
                onClick={() => setShowProfileModal(true)}
              >
                👤 Profile & Settings
              </button>
              {user.role === 'NGO' && !user.is_approved && (
                <span className="approval-badge pending">Pending Approval</span>
              )}
              {user.role === 'NGO' && user.is_approved && (
                <span className="approval-badge approved">Verified Partner</span>
              )}
            </div>
          </div>
        </div>
        {user.role === 'NGO' && !user.is_approved && (
          <div className="alert-banner warning">
            <span role="img" aria-label="warning">⚠️</span>
            Your account is pending approval by an administrator. You can view the feed but cannot accept donations yet.
          </div>
        )}
      </header>

      {/* Tabs */}
      <div className="tab-container" style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', borderBottom: '1px solid var(--surface-border)', paddingBottom: '1.5rem' }}>
        {user.role !== 'Admin' && (
          <>
            <button 
              className={`filter-btn ${activeTab === 'Active' ? 'active' : ''}`}
              onClick={() => setActiveTab('Active')}
            >
              Active Tracker
            </button>
            <button 
              className={`filter-btn ${activeTab === 'History' ? 'active' : ''}`}
              onClick={() => setActiveTab('History')}
            >
              Past History
            </button>
          </>
        )}
        {(user.role === 'NGO' || user.role === 'Receiver') && (
          <button 
            className={`filter-btn ${activeTab === 'Inventory' ? 'active' : ''}`}
            onClick={() => setActiveTab('Inventory')}
            style={{ border: '2px solid var(--primary)', color: 'var(--primary)' }}
          >
            📦 Virtual Pantry (In Stock)
          </button>
        )}
        {user.role === 'Admin' && (
          <button 
            className={`filter-btn ${activeTab === 'Admin' ? 'active' : ''}`}
            onClick={() => setActiveTab('Admin')}
            style={{ border: '2px solid #6366f1', color: '#6366f1' }}
          >
            🛡️ Admin Panel
          </button>
        )}
      </div>

      {/* Global Filter Bar */}
      {activeTab === 'Active' && (
      <div className="filter-bar">
        <span className="filter-label">Filter by Category:</span>
        <div className="filter-options">
          <button 
            className={`filter-btn ${selectedFilter === 'All' ? 'active' : ''}`}
            onClick={() => setSelectedFilter('All')}
          >
            All Items
          </button>
          {CATEGORIES.map(cat => (
            <button 
              key={cat}
              className={`filter-btn ${selectedFilter === cat ? 'active' : ''}`}
              onClick={() => setSelectedFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>
      )}

      <div className="dashboard-grid">
        {user.role === "Donor" && activeTab === 'Active' && (
          <>
            {/* Post Donation Section */}
            <div className="main-section">
              <div className="card donation-form-card">
                <div className="card-header">
                  <h2 className="card-title">Initiate a Donation</h2>
                  <p className="card-subtitle">Choose a category and provide details to reach those in need.</p>
                </div>
                
                <form onSubmit={handleCreateDonation} className="donation-form">
                  <div className="grid-cols-2 gap-1-5">
                    <div className="input-group">
                      <label>Donation Category</label>
                      <select 
                        name="category" 
                        className="select" 
                        required 
                        value={formCategory} 
                        onChange={(e) => setFormCategory(e.target.value)}
                      >
                        {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                      </select>
                    </div>
                    <div className="input-group">
                      <label> {formCategory === 'Money' ? 'Donation Title' : formCategory === 'Food' ? 'Food Item / Title' : 'Item Name / Title'} <span className="required">*</span></label>
                      <input name="food_type" className="input" required placeholder={
                        formCategory === 'Food' ? "e.g. Freshly Baked Bread" :
                        formCategory === 'Clothes' ? "e.g. Winter Coats" :
                        formCategory === 'Money' ? "e.g. Emergency Relief Fund" :
                        formCategory === 'Medical Supplies' ? "e.g. First Aid Kits" :
                        "e.g. Household Goods"
                      } />
                    </div>
                  </div>

                  <div className="input-group">
                    <label>Description <span className="required">*</span></label>
                    <textarea name="description" className="input" required placeholder="Provide details about the condition, ingredients, quantity, or specifics..." rows={3} />
                  </div>

                  {/* Dynamic Category Specific Fields */}
                  <div className="dynamic-fields-container" style={{ 
                    padding: '1.5rem', 
                    background: 'rgba(5, 150, 105, 0.03)', 
                    borderRadius: '1.25rem', 
                    border: '1px dashed var(--surface-border)',
                    marginBottom: '1rem'
                  }}>
                    {formCategory === 'Food' && (
                      <div className="flex-column gap-1">
                        <div className="grid-cols-2 gap-1-5">
                          <div className="input-group">
                            <label>Quantity (units/kg) <span className="required">*</span></label>
                            <input type="number" name="quantity" className="input" required placeholder="10" min="1" />
                          </div>
                          <div className="input-group">
                             <label>Expiry Date <span className="required">*</span></label>
                             <input type="date" name="expiry" className="input" required min={new Date().toISOString().split('T')[0]} />
                          </div>
                        </div>
                        <div className="grid-cols-2 gap-1-5">
                          <div className="input-group">
                            <label>Packaging Type</label>
                            <select name="packaging_type" className="select">
                              <option value="Boxed">Boxed</option>
                              <option value="Canned">Canned</option>
                              <option value="Plastic Wrap">Plastic Wrap</option>
                              <option value="Bulk/Loose">Bulk / Loose</option>
                            </select>
                          </div>
                          <div className="input-group">
                            <label>Allergies Info <span className="required">*</span></label>
                            <input name="allergens" className="input" required placeholder="e.g. Contains Nuts, Dairy-free" />
                          </div>
                        </div>
                      </div>
                    )}

                    {formCategory === 'Clothes' && (
                      <div className="flex-column gap-1">
                        <div className="grid-cols-2 gap-1-5">
                          <div className="input-group">
                            <label>Clothing Type <span className="required">*</span></label>
                            <select name="clothing_type" className="select" required>
                              <option value="Shirt">Shirt</option>
                              <option value="Pants">Pants</option>
                              <option value="Jacket/Coat">Jacket / Coat</option>
                              <option value="Shoes">Shoes</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                          <div className="input-group">
                            <label>Size <span className="required">*</span></label>
                            <select name="size" className="select" required>
                              <option value="XS">XS (Extra Small)</option>
                              <option value="S">S (Small)</option>
                              <option value="M">M (Medium)</option>
                              <option value="L">L (Large)</option>
                              <option value="XL">XL (Extra Large)</option>
                              <option value="XXL">XXL (Double Extra Large)</option>
                              <option value="Child/One Size">Child / One Size</option>
                              <option value="Custom">Custom / See Description</option>
                            </select>
                          </div>
                        </div>
                        <div className="grid-cols-2 gap-1-5">
                          <div className="input-group">
                            <label>Gender / Age Group <span className="required">*</span></label>
                            <select name="gender_age" className="select" required>
                              <option value="Men">Men</option>
                              <option value="Women">Women</option>
                              <option value="Unisex">Unisex</option>
                              <option value="Children">Children</option>
                              <option value="Infant">Infant</option>
                            </select>
                          </div>
                          <div className="input-group">
                            <label>Condition <span className="required">*</span></label>
                            <select name="condition" className="select" required>
                              <option value="New with Tags">New with Tags</option>
                              <option value="Excellent">Excellent (Like New)</option>
                              <option value="Good">Good (Slight Wear)</option>
                              <option value="Fair">Fair (Wearable)</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}

                    {formCategory === 'Money' && (
                      <div className="grid-cols-2 gap-1-5">
                        <div className="input-group">
                          <label>Amount ($) <span className="required">*</span></label>
                          <input type="number" name="amount" className="input" required placeholder="50.00" min="1" step="0.01" />
                        </div>
                        <div className="input-group">
                          <label>Payment Method <span className="required">*</span></label>
                          <select name="payment_method" className="select" required>
                            <option value="Credit/Debit Card">Credit / Debit Card</option>
                            <option value="PayPal">PayPal</option>
                            <option value="Bank Transfer">Bank Transfer</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {formCategory === 'Medical Supplies' && (
                      <div className="flex-column gap-1">
                        <div className="grid-cols-2 gap-1-5">
                          <div className="input-group">
                            <label>Quantity <span className="required">*</span></label>
                            <input type="number" name="quantity" className="input" required placeholder="5" min="1" />
                          </div>
                          <div className="input-group">
                             <label>Expiry Date <span className="required">*</span></label>
                             <input type="date" name="expiry" className="input" required min={new Date().toISOString().split('T')[0]} />
                          </div>
                        </div>
                        <div className="input-group">
                          <label>Usage Instructions <span className="required">*</span></label>
                          <textarea name="usage_instructions" className="input" required placeholder="e.g. Keep refrigerated, apply once daily..." rows={2} />
                        </div>
                      </div>
                    )}

                    {formCategory === 'Others' && (
                      <div className="grid-cols-2 gap-1-5">
                        <div className="input-group">
                          <label>Quantity <span className="required">*</span></label>
                          <input type="number" name="quantity" className="input" required placeholder="1" min="1" />
                        </div>
                        <div className="input-group">
                           <label>Additional Info (Optional)</label>
                           <input name="extra_info" className="input" placeholder="e.g. fragile, heavy" />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="input-group">
                    <label>Pickup Address <span className="sublabel">({formCategory === 'Money' ? 'Not required for monetary donations' : 'Where items can be collected'})</span></label>
                    <div className="autocomplete-container">
                      <input 
                        name="pickup_address" 
                        className="input" 
                        value={pickupAddress} 
                        onChange={handleAddressChange}
                        required={formCategory !== 'Money'} 
                        disabled={formCategory === 'Money'} 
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
                    <label>Visual Proof / Reference (Photo)</label>
                    <div className="file-input-wrapper">
                      <input 
                        type="file" 
                        name="food_image" 
                        accept="image/*" 
                        className="input file-input" 
                        required={['Food', 'Clothes', 'Medical Supplies'].includes(formCategory)} 
                      />
                      <span className="file-hint">
                        {['Food', 'Clothes', 'Medical Supplies'].includes(formCategory) 
                          ? "Required: Helps NGOs verify the condition." 
                          : "Optional: Encouraged for better visibility."}
                      </span>
                    </div>
                  </div>

                  <div className="safety-declaration">
                    <label className="checkbox-label">
                      <input type="checkbox" name="safety_confirmed" required />
                      <span><strong>I confirm</strong> these details are accurate and the donation is safe and hygienically prepared/handled.</span>
                    </label>
                  </div>

                  {formError && (
                    <div className="error-banner" style={{ 
                      padding: '1rem', 
                      background: 'rgba(239, 68, 68, 0.1)', 
                      color: 'var(--danger)', 
                      borderRadius: '1rem', 
                      marginBottom: '1.5rem',
                      fontWeight: '700',
                      border: '1px solid rgba(239, 68, 68, 0.2)'
                    }}>
                      ⚠️ {formError}
                    </div>
                  )}

                  <button type="submit" className="btn btn-primary btn-lg" disabled={isSubmitting}>
                    {isSubmitting ? 'Broadcasting...' : `Broadcast ${formCategory} Donation`}
                  </button>
                </form>
              </div>
            </div>

            {/* Sidebar with Stats and History */}
            <div className="side-section">
              <div className="stats-grid">
                <div className="stat-card">
                  <span className="stat-value">{donations.filter(d => d.donor_id === user.id).length}</span>
                  <span className="stat-label">Total Contributions</span>
                </div>
                <div className="stat-card success">
                  <span className="stat-value">{donations.filter(d => d.donor_id === user.id && d.status === 'Delivered').length}</span>
                  <span className="stat-label">Successful Deliveries</span>
                </div>
              </div>

              <div className="recent-activity">
                <h3 className="section-title">Your Recent Activity</h3>
                <div className="activity-list">
                  {donations.filter(d => d.donor_id === user.id).slice(0, 5).map(d => (
                    <div key={d.id} className="activity-item">
                      <div className="activity-icon" style={{ backgroundColor: `${getCategoryColor(d.category)}20`, color: getCategoryColor(d.category) }}>
                        {d.category[0]}
                      </div>
                      <div className="activity-details">
                        <div className="activity-top">
                          <strong>{d.food_type}</strong>
                          <span className={`status-tag ${d.status.toLowerCase().replace(' ', '-')}`}>{d.status}</span>
                        </div>
                        <p>{d.category} • {new Date(d.created_at).toLocaleDateString()}</p>
                      </div>
                    </div>
                  ))}
                  {donations.filter(d => d.donor_id === user.id).length === 0 && (
                    <div className="empty-state">No recent activity. Start by donating!</div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {(user.role === "NGO" || user.role === "Receiver" || user.role === "Volunteer" || activeTab === "History" || activeTab === "Inventory") && (
          <div className="full-width-section">
            <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {activeTab === 'Active' ? '📦 Current Assignments' : activeTab === 'History' ? '📜 Past Activity' : '🏠 Virtual Pantry (In Stock)'}
              <span style={{ fontSize: '0.9rem', fontWeight: '500', color: 'var(--text-dim)', background: '#f3f4f6', padding: '0.2rem 0.6rem', borderRadius: '1rem' }}>
                {(user.role === "Donor" ? displayedDonations.filter(d => d.donor_id === user.id) : displayedDonations).length} items
              </span>
            </h2>
            
            <motion.div layout className="content-grid">
              <AnimatePresence mode="popLayout">
                {(user.role === "Donor" ? displayedDonations.filter(d => d.donor_id === user.id) : displayedDonations).map((d) => (
                  <motion.div 
                    key={d.id} 
                    layout
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    whileHover={{ y: -8, transition: { duration: 0.2 } }}
                    className="donation-card"
                  >
                    <div className="card-image">
                      {d.food_image_url ? (
                        <img src={d.food_image_url} alt={d.food_type} />
                      ) : (
                        <div className="image-placeholder">No Image</div>
                      )}
                      <div className="category-badge" style={{ backgroundColor: getCategoryColor(d.category) }}>
                        {d.category}
                      </div>
                    </div>
                    
                    <div className="card-body">
                      <div className="card-top">
                        <div style={{ flex: 1 }}>
                          <h3 className="item-title">{d.food_type}</h3>
                          {d.category === 'Food' && d.status !== 'Completed' && (
                            <div style={{ marginTop: '0.5rem' }}>
                              <CountdownTimer expiryTime={d.expiry_time} />
                            </div>
                          )}
                        </div>
                        <span className={`status-badge ${d.status.toLowerCase().replace(' ', '-')}`}>{d.status}</span>
                      </div>
                      
                      <p className="item-desc">{d.description}</p>
                      
                      <div className="item-meta">
                        {(user.role === "Volunteer" || ((user.role === "NGO" || user.role === "Receiver") && d.status !== "Pending")) && (
                          <>
                            <MapComponent 
                                donorCoords={[d.pickup_lat || 40.7128, d.pickup_lng || -74.0060]}
                                receiverCoords={d.receiver_lat ? [d.receiver_lat, d.receiver_lng] : undefined}
                                volunteerCoords={d.volunteer_lat ? [d.volunteer_lat, d.volunteer_lng] : undefined}
                                donorName={d.donor_name}
                                receiverName={d.receiver_name}
                                volunteerName={d.volunteer_name}
                            />
                            {user.role === "Volunteer" && (
                              <div className="flex gap-1" style={{ marginBottom: '1rem' }}>
                                <a 
                                  href={`https://www.google.com/maps/dir/?api=1&destination=${d.pickup_lat || 40.7128},${d.pickup_lng || -74.0060}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-secondary flex-1 text-center"
                                  style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                                >
                                  📍 Navigate to Pickup
                                </a>
                                <a 
                                  href={`https://www.google.com/maps/dir/?api=1&destination=${d.receiver_lat},${d.receiver_lng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-primary flex-1 text-center"
                                  style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                                >
                                  🚚 Navigate to Delivery
                                </a>
                              </div>
                            )}
                          </>
                        )}
                        <div className="meta-row">
                          <span className="meta-label">Quantity:</span>
                          <span className="meta-value">{d.quantity_kg || 'N/A'}</span>
                        </div>
                        <div className="meta-row">
                          <span className="meta-label">Pickup:</span>
                          <span className="meta-value truncate">{d.pickup_address}</span>
                        </div>
                        {d.receiver_address && (
                          <div className="meta-row">
                            <span className="meta-label">Deliver To:</span>
                            <span className="meta-value truncate">{d.receiver_address} ({d.receiver_name})</span>
                          </div>
                        )}
                        {d.volunteer_name && (
                          <div className="meta-row" style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid #eee' }}>
                            <span className="meta-label">Volunteer:</span>
                            <span className="meta-value">{d.volunteer_name} ({d.volunteer_contact})</span>
                          </div>
                        )}
                      </div>

                      <div className="card-actions">
                        {user.role === "Admin" && d.role === "NGO" && !d.is_approved && (
                          <button className="btn btn-secondary full-width" onClick={async () => {
                             await fetch('/api/admin/approve', {
                               method: 'POST',
                               headers: { 'Content-Type': 'application/json' },
                               body: JSON.stringify({ userId: d.donor_id, approved: true }) 
                             });
                             fetchDonations();
                          }}>
                            Approve Organization
                          </button>
                        )}
                        {(user.role === "NGO" || user.role === "Receiver") && d.status === "Pending" && (
                          <button 
                            className={`btn btn-primary full-width ${!user.is_approved ? 'disabled' : ''}`} 
                            onClick={() => user.is_approved ? handleAcceptDonation(d.id) : alert("Your account is pending approval.")}
                            disabled={!user.is_approved}
                          >
                            {user.is_approved ? 'Accept & Assign' : 'Pending Approval'}
                          </button>
                        )}
                         {user.role === "Volunteer" && d.status === "Accepted" && (
                           <div className="flex-column gap-1" style={{ width: '100%' }}>
                             <button className="btn btn-primary full-width" onClick={async () => {
                               const res = await fetch('/api/assignments', { 
                                   method: 'PUT', 
                                   headers: { "Content-Type": "application/json" },
                                   body: JSON.stringify({ donation_id: d.id, status: 'Picked Up', volunteer_id: user.id })
                               });
                               if (!res.ok) {
                                 const err = await res.json();
                                 alert(`Error: ${err.error}`);
                               }
                               fetchDonations();
                             }}>
                               Mark as Picked Up
                             </button>
                             <button 
                               className="btn btn-outline full-width" 
                               style={{ color: '#b91c1c', border: '1px solid #fee2e2' }}
                               onClick={async () => {
                                 if(confirm("Decline this assignment? It will return to the dashboard for other volunteers.")) {
                                   await fetch('/api/assignments', { 
                                       method: 'PUT', 
                                       headers: { "Content-Type": "application/json" },
                                       body: JSON.stringify({ donation_id: d.id, status: 'Dropped' })
                                   });
                                   fetchDonations();
                                 }
                               }}
                             >
                               ✖ Decline Assignment
                             </button>
                           </div>
                         )}
                        {user.role === "Volunteer" && (d.status === "In Transit" || d.status === "In Progress") && (
                          <form onSubmit={async (e) => {
                            e.preventDefault();
                            const fd = new FormData(e.currentTarget);
                            fd.append('donation_id', d.id.toString());
                            fd.append('status', 'Delivered');
                            fd.append('volunteer_id', user.id.toString());
                             const res = await fetch('/api/assignments', { 
                                 method: 'PUT',
                                 body: fd
                             });
                             if (!res.ok) {
                               const err = await res.json();
                               alert(`Error: ${err.error}`);
                             }
                             fetchDonations();
                          }} className="flex-column gap-1" style={{ width: '100%' }}>
                            <div className="input-group" style={{ marginBottom: '0.5rem' }}>
                              <label style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>Upload Delivery Proof <span className="required">*</span></label>
                              <input type="file" name="proof_image" accept="image/*" required className="input file-input" style={{ padding: '0.5rem' }} />
                            </div>
                            <button type="submit" className="btn btn-secondary full-width">
                              Confirm Delivery & Upload Proof
                            </button>
                            <button 
                              type="button" 
                              className="btn btn-outline full-width" 
                              style={{ marginTop: '0.5rem', color: '#b91c1c', border: '1px solid #fee2e2', background: 'transparent' }}
                              onClick={async () => {
                                if(confirm("Are you sure you want to drop this task? It will be available for other volunteers.")) {
                                  await fetch('/api/assignments', { 
                                      method: 'PUT', 
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ donation_id: d.id, status: 'Dropped' })
                                  });
                                  fetchDonations();
                                }
                              }}
                            >
                              ✖ Drop Task
                            </button>
                          </form>
                        )}
                        {(user.role === "NGO" || user.role === "Receiver") && d.status === "Delivered" && (
                          <button className="btn btn-primary full-width" onClick={async () => {
                            await fetch('/api/assignments', { 
                                method: 'PUT',
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ donation_id: d.id, status: 'Completed'})
                            });
                            confetti({
                              particleCount: 150,
                              spread: 70,
                              origin: { y: 0.6 },
                              colors: ['#10b981', '#3b82f6', '#f59e0b']
                            });
                            fetchDonations();
                          }}>
                            Mark as Completed
                          </button>
                        )}
                        {(user.role === "NGO" || user.role === "Receiver") && d.status === "Completed" && d.dispute_status === "None" && (
                          <div style={{ marginTop: '1rem', borderTop: '1px solid #eee', paddingTop: '1rem' }}>
                            <button 
                              className="btn btn-outline full-width" 
                              style={{ color: '#b91c1c', borderColor: '#fee2e2', fontSize: '0.8rem' }}
                              onClick={() => {
                                const reason = prompt("Describe the issue (e.g., Damaged, Spoiled, Incorrect Quantity):");
                                if (reason) {
                                  fetch('/api/assignments/dispute', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ donation_id: d.id, reason })
                                  }).then(() => {
                                    alert("Report submitted. An admin will review this.");
                                    fetchDonations();
                                  });
                                }
                              }}
                            >
                              🚩 Report Issue / Dispute
                            </button>
                          </div>
                        )}
                        {d.dispute_status === "Pending" && (
                          <div style={{ marginTop: '1rem', padding: '0.75rem', background: '#fffbeb', borderRadius: '0.75rem', border: '1px solid #fde68a' }}>
                            <p style={{ margin: 0, fontSize: '0.75rem', color: '#92400e', fontWeight: 600 }}>
                              ⚠️ Dispute Pending: {d.dispute_reason}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {(user.role === "Donor" ? displayedDonations.filter(d => d.donor_id === user.id) : displayedDonations).length === 0 && (
                <div className="empty-state-large">
                  <div className="empty-icon">🌱</div>
                  <h3>No donations found</h3>
                  <p>Check back later or adjust your filters.</p>
                </div>
              )}
            </motion.div>
          </div>
        )}
        {user.role === 'Admin' && activeTab === 'Admin' && (
          <div className="full-width-section">
            <h2 className="section-title">🛡️ User Management & Approval</h2>
            <div className="admin-table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name / Org</th>
                    <th>Role</th>
                    <th>Location / Address</th>
                    <th>Credentials / ID</th>
                    <th>Approval Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {allUsers.map(u => (
                    <tr key={u.id}>
                      <td><strong>{u.name}</strong><br/><span style={{fontSize: '0.7rem', color: 'var(--text-dim)'}}>{u.email}</span></td>
                      <td><span className="role-chip">{u.role}</span></td>
                      <td style={{ maxWidth: '200px', fontSize: '0.8rem' }}>{u.address || 'N/A'}</td>
                      <td>
                        {u.proof_file_url ? (
                          <a href={u.proof_file_url} target="_blank" rel="noopener noreferrer" className="link-text">
                            📄 View ID Proof
                          </a>
                        ) : (
                          <span style={{ color: '#9ca3af' }}>No ID Uploaded</span>
                        )}
                      </td>
                      <td>
                        {u.is_approved ? (
                          <span className="status-badge delivered">Verified</span>
                        ) : (
                          <span className="status-badge pending">Pending Approval</span>
                        )}
                      </td>
                      <td>
                        {u.role === 'NGO' || u.role === 'Receiver' ? (
                          <button 
                            className={`btn ${u.is_approved ? 'btn-outline' : 'btn-primary'}`}
                            style={{ fontSize: '0.75rem', padding: '0.4rem 0.8rem', whiteSpace: 'nowrap' }}
                            onClick={async (e) => {
                              e.preventDefault();
                              await fetch('/api/admin/approve', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ userId: u.id, approved: !u.is_approved })
                              });
                              await fetchAllUsers();
                            }}
                          >
                            {u.is_approved ? 'Revoke Approval' : 'Approve Organization'}
                          </button>
                        ) : (
                          <span style={{ color: '#9ca3af', fontSize: '0.75rem' }}>Auto-Approved</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

        <AnimatePresence>
          {showProfileModal && (
            <div className="modal-overlay" onClick={() => setShowProfileModal(false)}>
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="modal-content profile-modal"
                onClick={e => e.stopPropagation()}
                style={{ position: 'relative' }}
              >
                <div className="modal-header" style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 800 }}>⚙️ Operational Settings</h2>
                  <button onClick={() => setShowProfileModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.5rem' }}>✖</button>
                </div>
                <form onSubmit={handleUpdateProfile}>
                  <div className="form-grid" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <div className="input-group">
                      <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 700 }}>Name / Organization</label>
                      <input type="text" className="input" value={user.name} disabled style={{ background: '#f9fafb' }} />
                    </div>
                    <div className="input-group">
                      <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 700 }}>Account Role</label>
                      <input type="text" className="input" value={user.role} disabled style={{ background: '#f9fafb' }} />
                    </div>
                    <div className="input-group">
                      <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 700 }}>Primary Address</label>
                      <input type="text" className="input" value={user.address} disabled style={{ background: '#f9fafb' }} />
                    </div>
                    {(user.role === 'NGO' || user.role === 'Receiver' || user.role === 'Donor') && (
                      <div className="input-group">
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 700 }}>Operating Hours</label>
                        <div className="flex gap-1" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <input 
                            type="time" 
                            className="input" 
                            value={profileData.operating_hours.open}
                            onChange={e => setProfileData({...profileData, operating_hours: {...profileData.operating_hours, open: e.target.value}})}
                          />
                          <span style={{color: 'var(--text-dim)'}}>to</span>
                          <input 
                            type="time" 
                            className="input" 
                            value={profileData.operating_hours.close}
                            onChange={e => setProfileData({...profileData, operating_hours: {...profileData.operating_hours, close: e.target.value}})}
                          />
                        </div>
                      </div>
                    )}
                    {user.role === 'Volunteer' && (
                      <>
                        <div className="input-group">
                          <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 700 }}>Max Carrying Capacity (kg)</label>
                          <input 
                            type="number" 
                            className="input" 
                            value={profileData.capacity}
                            onChange={e => setProfileData({...profileData, capacity: parseFloat(e.target.value)})}
                          />
                        </div>
                        <div className="input-group">
                          <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 700 }}>Vehicle Type</label>
                          <select 
                            className="input" 
                            value={profileData.vehicle_type}
                            onChange={e => setProfileData({...profileData, vehicle_type: e.target.value})}
                          >
                            <option>Bicycle</option>
                            <option>Motorcycle</option>
                            <option>Sedan</option>
                            <option>Van</option>
                            <option>Truck</option>
                          </select>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="modal-actions" style={{ marginTop: '2rem' }}>
                    <button type="submit" className="btn btn-primary full-width">Save Settings</button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

      <style jsx>{`
        .admin-table-container {
          background: white;
          border-radius: 2rem;
          overflow: hidden;
          box-shadow: var(--card-shadow);
          border: 1px solid var(--surface-border);
        }
        .admin-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.9rem;
        }
        .admin-table th {
          background: #f9fafb;
          padding: 1rem 1.5rem;
          text-align: left;
          font-weight: 800;
          color: var(--text-dim);
          border-bottom: 2px solid var(--surface-border);
        }
        .admin-table td {
          padding: 1.25rem 1.5rem;
          border-bottom: 1px solid #f3f4f6;
        }
        .role-chip {
          background: #eef2ff;
          color: #4338ca;
          padding: 0.2rem 0.6rem;
          border-radius: 0.5rem;
          font-weight: 700;
          font-size: 0.75rem;
        }
        .link-text {
          color: var(--primary);
          font-weight: 600;
          text-decoration: none;
          font-size: 0.8rem;
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
        }
        .link-text:hover {
          text-decoration: underline;
        }

        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0,0,0,0.5);
          backdrop-filter: blur(8px);
          z-index: 2000;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1rem;
        }
        .profile-modal {
          max-width: 500px;
          width: 100%;
          background: white;
          border-radius: 2rem;
          padding: 2.5rem;
          box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25);
        }

        .dashboard-container {
          max-width: 1400px;
          margin: 0 auto;
          padding: 2rem;
          color: var(--text-active);
        }

        .dashboard-header {
          margin-bottom: 2.5rem;
          padding-bottom: 2rem;
          border-bottom: 1px solid var(--surface-border);
        }

        .header-content {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 1.5rem;
        }

        .welcome-text {
          font-size: 2.5rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          margin-bottom: 0.5rem;
        }

        .text-primary { color: var(--primary); }

        .subtitle {
          color: var(--text-muted);
          font-size: 1.1rem;
        }

        .user-profile-badge {
          background: white;
          padding: 0.75rem 1.5rem;
          border-radius: 1.25rem;
          box-shadow: var(--card-shadow);
          display: flex;
          flex-direction: column;
          gap: 0.25rem;
          border: 1px solid var(--surface-border);
        }

        .role-indicator {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-weight: 700;
          font-size: 0.9rem;
          color: var(--primary);
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        .dot {
          width: 8px;
          height: 8px;
          background: var(--primary);
          border-radius: 50%;
          display: inline-block;
        }

        .user-email {
          color: var(--text-muted);
          font-size: 0.85rem;
          font-weight: 500;
        }

        .required {
          color: var(--danger);
          font-weight: 900;
          margin-left: 0.25rem;
        }

        .sublabel {
          font-weight: 400;
          font-size: 0.8rem;
          color: var(--text-dim);
          font-style: italic;
        }

        .filter-bar {
          display: flex;
          align-items: center;
          gap: 1.5rem;
          margin-bottom: 3rem;
          flex-wrap: wrap;
        }

        .filter-label {
          font-weight: 700;
          color: var(--text-active);
          font-size: 0.95rem;
        }

        .filter-options {
          display: flex;
          gap: 0.75rem;
        }

        .filter-btn {
          padding: 0.6rem 1.25rem;
          border-radius: 999px;
          border: 1px solid var(--surface-border);
          background: white;
          cursor: pointer;
          font-weight: 600;
          font-size: 0.9rem;
          transition: all 0.2s ease;
          color: var(--text-muted);
        }

        .filter-btn:hover {
          border-color: var(--primary);
          color: var(--primary);
          background: var(--background);
        }

        .filter-btn.active {
          background: var(--primary);
          color: white;
          border-color: var(--primary);
          box-shadow: 0 4px 12px rgba(5, 150, 105, 0.2);
        }

        .dashboard-grid {
          display: grid;
          grid-template-columns: 1.5fr 1fr;
          gap: 2.5rem;
        }

        .full-width-section {
          grid-column: 1 / -1;
        }

        .card {
          background: white;
          border-radius: 2rem;
          padding: 2.5rem;
          box-shadow: var(--card-shadow);
          border: 1px solid var(--surface-border);
        }

        .card-header {
          margin-bottom: 2rem;
        }

        .card-title {
          font-size: 1.8rem;
          font-weight: 800;
          margin-bottom: 0.5rem;
          color: var(--text-active);
        }

        .card-subtitle {
          color: var(--text-muted);
          font-size: 0.95rem;
        }

        .donation-form {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }

        .input-group label {
          display: block;
          font-weight: 700;
          margin-bottom: 0.6rem;
          font-size: 0.9rem;
          color: var(--text-active);
        }

        .input, .select, textarea {
          padding: 1rem 1.25rem;
          border-radius: 1rem;
          border: 1px solid var(--surface-border);
          background: #f9fafb;
          width: 100%;
          font-family: inherit;
          font-size: 1rem;
          transition: all 0.2s ease;
        }

        .input:focus, .select:focus, textarea:focus {
          outline: none;
          background: white;
          border-color: var(--primary);
          box-shadow: 0 0 0 4px rgba(5, 150, 105, 0.1);
        }

        .file-input-wrapper {
          position: relative;
        }

        .file-input {
          padding: 0.75rem;
          font-size: 0.9rem;
        }

        .file-hint {
          display: block;
          font-size: 0.8rem;
          color: var(--text-dim);
          margin-top: 0.4rem;
        }

        .safety-declaration {
          background: #fef2f2;
          padding: 1.25rem;
          border-radius: 1.25rem;
          border: 1px solid #fee2e2;
        }

        .checkbox-label {
          display: flex;
          gap: 1rem;
          cursor: pointer;
          font-size: 0.9rem;
          font-weight: 600;
          color: #991b1b;
        }

        .checkbox-label input {
          width: 18px;
          height: 18px;
          accent-color: var(--primary);
        }

        .btn {
          padding: 1rem 2rem;
          border-radius: 1.25rem;
          font-weight: 700;
          cursor: pointer;
          border: none;
          transition: all 0.3s ease;
          font-size: 1rem;
          display: inline-flex;
          justify-content: center;
          align-items: center;
        }

        .btn-primary {
          background: var(--primary);
          color: white;
          box-shadow: 0 8px 20px -6px rgba(5, 150, 105, 0.4);
        }

        .btn-primary:hover {
          background: var(--primary-hover);
          transform: translateY(-2px);
          box-shadow: 0 12px 24px -8px rgba(5, 150, 105, 0.5);
        }

        .btn-lg {
          padding: 1.25rem 2rem;
          font-size: 1.1rem;
        }

        .full-width { width: 100%; }

        .stat-card {
          background: white;
          padding: 2rem;
          border-radius: 2rem;
          box-shadow: var(--card-shadow);
          text-align: center;
          border: 1px solid var(--surface-border);
          margin-bottom: 1.5rem;
        }

        .stat-card.success {
          background: #ecfdf5;
          border-color: #d1fae5;
        }

        .stat-value {
          display: block;
          font-size: 3rem;
          font-weight: 900;
          color: var(--primary);
          line-height: 1;
          margin-bottom: 0.5rem;
        }

        .stat-label {
          color: var(--text-muted);
          font-size: 0.85rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        .section-title {
          font-size: 1.25rem;
          font-weight: 800;
          margin-bottom: 1.5rem;
          padding-left: 0.5rem;
        }

        .activity-list {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .notification-wrapper {
          position: relative;
          margin-right: 1.5rem;
        }
        .notification-bell {
          background: #f3f4f6;
          border: none;
          width: 40px;
          height: 40px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          position: relative;
          font-size: 1.2rem;
          transition: all 0.2s ease;
        }
        .notification-bell:hover { background: #e5e7eb; transform: scale(1.05); }
        .notification-count {
          position: absolute;
          top: -2px;
          right: -2px;
          background: #ef4444;
          color: white;
          font-size: 0.65rem;
          min-width: 18px;
          height: 18px;
          padding: 0 4px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          border: 2px solid white;
        }
        .notification-dropdown {
          position: absolute;
          top: calc(100% + 10px);
          right: 0;
          width: 320px;
          background: white;
          border-radius: 1.25rem;
          box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1);
          border: 1px solid var(--surface-border);
          z-index: 1000;
          overflow: hidden;
        }
        .dropdown-header { padding: 1rem; border-bottom: 1px solid var(--surface-border); background: #f9fafb; }
        .dropdown-header h3 { font-size: 0.9rem; font-weight: 800; margin: 0; }
        .dropdown-list { max-height: 400px; overflow-y: auto; }
        .notification-item {
          padding: 1rem;
          border-bottom: 1px solid #f3f4f6;
          cursor: pointer;
          transition: background 0.2s ease;
        }
        .notification-item:hover { background: #f9fafb; }
        .notification-item.unread { border-left: 3px solid var(--primary); background: #f0fdf4; }
        .notification-item p { font-size: 0.85rem; margin: 0 0 0.25rem; line-height: 1.4; color: var(--text-active); }
        .notification-time { font-size: 0.7rem; color: var(--text-dim); }

        .approval-badge {
          font-size: 0.65rem;
          padding: 0.2rem 0.6rem;
          border-radius: 1rem;
          font-weight: 700;
          margin-left: 0.5rem;
          vertical-align: middle;
        }
        .approval-badge.pending { background: #fff7ed; color: #9a3412; border: 1px solid #fed7aa; }
        .approval-badge.approved { background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; }

        .alert-banner {
          margin: 1rem 2rem 0;
          padding: 1rem 1.5rem;
          border-radius: 1rem;
          font-size: 0.9rem;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 0.75rem;
          animation: slideIn 0.3s ease;
        }
        .alert-banner.warning { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }

        @keyframes slideIn {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .btn.disabled {
          opacity: 0.6;
          cursor: not-allowed;
          filter: grayscale(1);
        }

        .activity-item {
          background: white;
          padding: 1.25rem;
          border-radius: 1.5rem;
          display: flex;
          gap: 1.25rem;
          align-items: center;
          border: 1px solid var(--surface-border);
          transition: transform 0.2s ease;
        }

        .activity-item:hover {
          transform: translateX(5px);
          border-color: var(--primary);
        }

        .activity-icon {
          width: 48px;
          height: 48px;
          border-radius: 1rem;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.5rem;
          font-weight: 900;
        }

        .activity-details {
          flex: 1;
          overflow: hidden;
        }

        .activity-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 0.25rem;
        }

        .activity-details p {
          font-size: 0.85rem;
          color: var(--text-muted);
        }

        .status-tag {
          padding: 0.25rem 0.75rem;
          border-radius: 999px;
          font-size: 0.7rem;
          font-weight: 800;
          text-transform: uppercase;
        }

        .status-tag.pending { background: #fff7ed; color: #9a3412; }
        .status-tag.delivered { background: #f0fdf4; color: #166534; }
        .status-tag.accepted { background: #eff6ff; color: #1e40af; }
        .status-tag.expired { background: #fef2f2; color: #991b1b; }
        .status-tag.cancelled { background: #f4f4f5; color: #52525b; }

        .status-badge {
          padding: 0.35rem 0.85rem;
          border-radius: 999px;
          font-size: 0.75rem;
          font-weight: 700;
          border: 1px solid transparent;
        }
        .status-badge.pending { background: #fff7ed; color: #9a3412; border-color: #ffedd5; }
        .status-badge.accepted { background: #eff6ff; color: #1e40af; border-color: #dbeafe; }
        .status-badge.in-progress { background: #fefce8; color: #854d0e; border-color: #fef9c3; }
        .status-badge.in-transit { background: #fdf4ff; color: #86198f; border-color: #fae8ff; }
        .status-badge.delivered { background: #f0fdf4; color: #166534; border-color: #dcfce7; }
        .status-badge.completed { background: #f0fdf4; color: #166534; border-color: #dcfce7; }
        .status-badge.expired { background: #fef2f2; color: #991b1b; border-color: #fee2e2; }
        .status-badge.cancelled { background: #f4f4f5; color: #52525b; border-color: #e4e4e7; }

        .content-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
          gap: 2rem;
        }

        .donation-card {
          background: white;
          border-radius: 2rem;
          overflow: hidden;
          box-shadow: var(--card-shadow);
          border: 1px solid var(--surface-border);
          transition: all 0.3s ease;
          display: flex;
          flex-direction: column;
        }

        .donation-card:hover {
          transform: translateY(-10px);
          box-shadow: 0 20px 40px -15px rgba(5, 150, 105, 0.1);
        }

        .card-image {
          aspect-ratio: 16 / 9;
          height: auto;
          position: relative;
          background: #f3f4f6;
        }

        .card-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .image-placeholder {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%);
          color: var(--text-dim);
          font-weight: 700;
          font-size: 0.9rem;
          letter-spacing: 0.05em;
          text-transform: uppercase;
        }

        .category-badge {
          position: absolute;
          top: 1rem;
          right: 1rem;
          padding: 0.5rem 1rem;
          border-radius: 1rem;
          color: white;
          font-size: 0.8rem;
          font-weight: 800;
          box-shadow: 0 4px 12px rgba(0,0,0,0.2);
        }

        .card-body {
          padding: 1.5rem;
          display: flex;
          flex-direction: column;
          flex: 1;
        }

        .card-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 1rem;
        }

        .item-title {
          font-size: 1.25rem;
          font-weight: 800;
          line-height: 1.2;
        }

        .item-desc {
          font-size: 0.9rem;
          color: var(--text-muted);
          margin-bottom: 1.5rem;
        }

        .item-meta {
          background: #f9fafb;
          padding: 1rem;
          border-radius: 1.25rem;
          margin-bottom: 1.5rem;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }

        .meta-row {
          display: flex;
          justify-content: space-between;
          font-size: 0.85rem;
        }

        .meta-label {
          color: var(--text-dim);
          font-weight: 600;
        }

        .meta-value {
          color: var(--text-active);
          font-weight: 700;
        }

        .truncate {
          word-break: break-word;
        }

        .loader {
          width: 48px;
          height: 48px;
          border: 5px solid var(--background);
          border-bottom-color: var(--primary);
          border-radius: 50%;
          animation: rotation 1s linear infinite;
        }

        @keyframes rotation {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        @media (max-width: 1024px) {
          .dashboard-grid { grid-template-columns: 1fr; }
        }

        @media (max-width: 768px) {
          .welcome-text { font-size: 2rem; }
          .dashboard-container { padding: 1rem; }
          .grid-cols-2 { grid-template-columns: 1fr; }
        }
        .flex { display: flex; }
        .gap-1 { gap: 1rem; }
        .flex-1 { flex: 1; }
        .text-center { text-align: center; }
      `}</style>
    </div>
  );
}
