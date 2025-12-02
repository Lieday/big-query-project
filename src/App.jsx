import React, { useState, useEffect } from 'react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Upload, Database, TrendingUp, ShoppingCart, Users, DollarSign, MapPin, Calendar, RefreshCw } from 'lucide-react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import './index.css';

const App = () => {
  const [transactions, setTransactions] = useState([]);
  const [bigQueryConnected, setBigQueryConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dataSource, setDataSource] = useState('sample');

  // Initial sample data
  const initialSampleData = [
    { id: 1, wilaya: 'Alger', product: 'Electronics', amount: 45000, date: '2024-01-15', category: 'Tech', customer_age: 28 },
    { id: 2, wilaya: 'Oran', product: 'Clothing', amount: 8500, date: '2024-01-16', category: 'Fashion', customer_age: 34 },
    { id: 3, wilaya: 'Constantine', product: 'Home Appliances', amount: 32000, date: '2024-01-17', category: 'Home', customer_age: 42 },
    { id: 4, wilaya: 'Alger', product: 'Books', amount: 3200, date: '2024-01-18', category: 'Education', customer_age: 25 },
    { id: 5, wilaya: 'Oran', product: 'Electronics', amount: 67000, date: '2024-01-19', category: 'Tech', customer_age: 31 },
  ];

  useEffect(() => {
    // Load from localStorage or use initial sample
    const savedData = localStorage.getItem('dashboardTransactions');
    if (savedData) {
      setTransactions(JSON.parse(savedData));
      setDataSource('loaded');
    } else {
      setTransactions(initialSampleData);
      localStorage.setItem('dashboardTransactions', JSON.stringify(initialSampleData));
    }
  }, []);

  // Save to localStorage whenever transactions change
  useEffect(() => {
    if (transactions.length > 0) {
      localStorage.setItem('dashboardTransactions', JSON.stringify(transactions));
    }
  }, [transactions]);

  // DYNAMIC DATA PROCESSING FUNCTIONS
  const processTransactions = (data) => {
    // Ensure data has correct structure
    return data.map((row, index) => ({
      id: row.id || index + 1,
      wilaya: row.wilaya || 'Unknown',
      product: row.product || 'Unknown Product',
      amount: parseFloat(row.amount) || 0,
      date: row.date || new Date().toISOString().split('T')[0],
      category: row.category || 'Other',
      customer_age: parseInt(row.customer_age) || 0
    }));
  };

  const calculateCategoryStats = (data) => {
    const categories = {};
    data.forEach(t => {
      if (!categories[t.category]) {
        categories[t.category] = { category: t.category, sales: 0, orders: 0 };
      }
      categories[t.category].sales += t.amount;
      categories[t.category].orders += 1;
    });
    
    return Object.values(categories).map(c => ({
      ...c,
      avgOrder: c.orders > 0 ? Math.round(c.sales / c.orders) : 0
    }));
  };

  const calculateWilayaDistribution = (data) => {
    const wilayas = {};
    data.forEach(t => {
      if (!wilayas[t.wilaya]) {
        wilayas[t.wilaya] = { wilaya: t.wilaya, orders: 0, revenue: 0 };
      }
      wilayas[t.wilaya].orders += 1;
      wilayas[t.wilaya].revenue += t.amount;
    });
    
    return Object.values(wilayas).sort((a, b) => b.revenue - a.revenue);
  };

  const calculateMonthlyTrends = (data) => {
    const months = {};
    data.forEach(t => {
      const date = new Date(t.date);
      const monthKey = date.toLocaleString('en', { month: 'short' });
      
      if (!months[monthKey]) {
        months[monthKey] = { month: monthKey, revenue: 0, orders: 0, date: date };
      }
      months[monthKey].revenue += t.amount;
      months[monthKey].orders += 1;
    });
    
    return Object.values(months)
      .sort((a, b) => a.date - b.date)
      .map(({ month, revenue, orders }) => ({ month, revenue, orders }));
  };

  // Get computed data
  const categoryStats = calculateCategoryStats(transactions);
  const wilayaDistribution = calculateWilayaDistribution(transactions);
  const monthlyTrends = calculateMonthlyTrends(transactions);

  const handleFileUpload = async (event, fileType) => {
    const file = event.target.files[0];
    if (!file) return;

    setLoading(true);

    try {
      // Try backend upload first
      const formData = new FormData();
      formData.append('file', file);

      try {
        const response = await fetch('http://localhost:5000/api/upload', {
          method: 'POST',
          body: formData
        });

        const result = await response.json();

        if (result.success && result.data) {
          const processed = processTransactions(result.data);
          // Append to existing data instead of replacing
          setTransactions(prev => [...prev, ...processed]);
          setDataSource('uploaded');
          alert(`✅ Successfully added ${processed.length} new records!`);
        }
      } catch (backendError) {
        console.log('Backend not available, parsing locally...');
        
        // Fallback to local parsing
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            let parsedData = [];
            
            if (fileType === 'csv') {
              Papa.parse(e.target.result, {
                header: true,
                dynamicTyping: true,
                skipEmptyLines: true,
                complete: (results) => {
                  parsedData = processTransactions(results.data);
                  setTransactions(prev => [...prev, ...parsedData]);
                  alert(`✅ Successfully added ${parsedData.length} new records!`);
                }
              });
            } else if (fileType === 'excel') {
              const workbook = XLSX.read(e.target.result, { type: 'binary' });
              const sheetName = workbook.SheetNames[0];
              const sheet = workbook.Sheets[sheetName];
              const jsonData = XLSX.utils.sheet_to_json(sheet);
              parsedData = processTransactions(jsonData);
              setTransactions(prev => [...prev, ...parsedData]);
              alert(`✅ Successfully added ${parsedData.length} new records!`);
            } else if (fileType === 'xml') {
              const parser = new DOMParser();
              const xmlDoc = parser.parseFromString(e.target.result, 'text/xml');
              const xmlTransactions = xmlDoc.getElementsByTagName('transaction');
              const xmlData = [];
              
              for (let i = 0; i < xmlTransactions.length; i++) {
                const trans = xmlTransactions[i];
                xmlData.push({
                  id: trans.getElementsByTagName('id')[0]?.textContent,
                  wilaya: trans.getElementsByTagName('wilaya')[0]?.textContent,
                  product: trans.getElementsByTagName('product')[0]?.textContent,
                  amount: trans.getElementsByTagName('amount')[0]?.textContent,
                  date: trans.getElementsByTagName('date')[0]?.textContent,
                  category: trans.getElementsByTagName('category')[0]?.textContent,
                  customer_age: trans.getElementsByTagName('customer_age')[0]?.textContent
                });
              }
              
              parsedData = processTransactions(xmlData);
              setTransactions(prev => [...prev, ...parsedData]);
              alert(`✅ Successfully added ${parsedData.length} new records from XML!`);
            }
          } catch (error) {
            console.error('Error parsing file:', error);
            alert('❌ Error parsing file: ' + error.message);
          }
        };

        if (fileType === 'excel') {
          reader.readAsBinaryString(file);
        } else {
          reader.readAsText(file);
        }
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      alert('❌ Error uploading file: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleBigQueryUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('http://localhost:5000/api/bigquery/upload', {
        method: 'POST',
        body: formData
      });

      const result = await response.json();

      if (result.success) {
        alert(`✅ Successfully uploaded ${result.recordCount} records to BigQuery!`);
        fetchBigQueryData();
      } else {
        alert('❌ BigQuery upload failed: ' + result.message);
      }
    } catch (error) {
      console.error('Error uploading to BigQuery:', error);
      alert('❌ Error: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchBigQueryData = async () => {
    setLoading(true);
    try {
      const response = await fetch('http://localhost:5000/api/bigquery/query?limit=1000');
      const result = await response.json();

      if (result.success && result.data) {
        const processed = processTransactions(result.data);
        setTransactions(processed);
        setDataSource('bigquery');
        alert(`✅ Loaded ${processed.length} records from BigQuery!`);
      }
    } catch (error) {
      console.error('Error fetching BigQuery data:', error);
      alert('❌ Cannot connect to backend. Make sure server is running.');
    } finally {
      setLoading(false);
    }
  };

  const connectBigQuery = async () => {
    try {
      const response = await fetch('http://localhost:5000/api/bigquery/test');
      const result = await response.json();

      if (result.success) {
        setBigQueryConnected(true);
        alert(`✅ Connected to BigQuery!\n\nProject: ${result.projectId}\nDatasets: ${result.datasetsCount}`);
        fetchBigQueryData();
      } else {
        alert('❌ BigQuery connection failed: ' + result.message);
      }
    } catch (error) {
      alert('❌ Cannot connect to backend server. Make sure it\'s running on port 5000.');
      console.error('Connection error:', error);
    }
  };

  const resetData = () => {
    if (confirm('Are you sure you want to reset to initial sample data?')) {
      setTransactions(initialSampleData);
      localStorage.setItem('dashboardTransactions', JSON.stringify(initialSampleData));
      setDataSource('sample');
      alert('✅ Data reset to initial sample!');
    }
  };

  const clearAllData = () => {
    if (confirm('Are you sure you want to clear ALL data?')) {
      setTransactions([]);
      localStorage.removeItem('dashboardTransactions');
      alert('✅ All data cleared!');
    }
  };

  const calculateKPIs = () => {
    if (transactions.length === 0) return { totalRevenue: 0, totalOrders: 0, avgOrder: 0, topWilaya: '-' };
    
    const totalRevenue = transactions.reduce((sum, t) => sum + t.amount, 0);
    const totalOrders = transactions.length;
    const avgOrder = totalRevenue / totalOrders;
    
    const wilayaRev = wilayaDistribution[0] || { wilaya: '-' };
    
    return {
      totalRevenue: totalRevenue.toLocaleString('fr-DZ'),
      totalOrders,
      avgOrder: avgOrder.toFixed(0),
      topWilaya: wilayaRev.wilaya
    };
  };

  const kpis = calculateKPIs();
  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D'];

  if (loading) return <div className="loading">Loading...</div>;

  return (
    <div className="container">
      {/* Header */}
      <div className="header">
        <h1>🇩🇿 Algerian E-commerce Analytics</h1>
        <p>Real-time insights into Algeria's digital marketplace trends | {transactions.length} transactions loaded</p>
        
        {/* Data Source Controls */}
        <div className="button-controls">
          <div>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => handleFileUpload(e, 'csv')}
              className="hidden-input"
              id="csv-upload"
            />
            <label htmlFor="csv-upload" className="btn btn-green">
              <Upload size={18} />
              Upload CSV
            </label>
          </div>
          
          <div>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => handleFileUpload(e, 'excel')}
              className="hidden-input"
              id="excel-upload"
            />
            <label htmlFor="excel-upload" className="btn btn-blue">
              <Upload size={18} />
              Upload Excel
            </label>
          </div>

          <div>
            <input
              type="file"
              accept=".xml"
              onChange={(e) => handleFileUpload(e, 'xml')}
              className="hidden-input"
              id="xml-upload"
            />
            <label htmlFor="xml-upload" className="btn btn-purple">
              <Upload size={18} />
              Upload XML
            </label>
          </div>

          <button
            onClick={connectBigQuery}
            className={`btn ${bigQueryConnected ? 'btn-connected' : 'btn-orange'}`}
          >
            <Database size={18} />
            {bigQueryConnected ? 'Connected to BigQuery ✓' : 'Connect BigQuery'}
          </button>

          <button onClick={resetData} className="btn btn-blue">
            <RefreshCw size={18} />
            Reset Sample Data
          </button>

          <button onClick={clearAllData} className="btn" style={{ background: '#ef4444' }}>
            Clear All Data
          </button>
        </div>
      </div>

      {transactions.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '60px', margin: '40px 0' }}>
          <h2>📊 No Data Available</h2>
          <p style={{ marginTop: '20px', fontSize: '1.2rem' }}>
            Upload a CSV, Excel, or XML file to get started, or click "Reset Sample Data"
          </p>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="kpi-grid">
            <div className="kpi-card kpi-card-blue">
              <div className="kpi-header">
                <DollarSign size={32} />
                <TrendingUp size={24} style={{ opacity: 0.7 }} />
              </div>
              <p className="kpi-label">Total Revenue</p>
              <p className="kpi-value">{kpis.totalRevenue} DA</p>
            </div>

            <div className="kpi-card kpi-card-green">
              <div className="kpi-header">
                <ShoppingCart size={32} />
                <Calendar size={24} style={{ opacity: 0.7 }} />
              </div>
              <p className="kpi-label">Total Orders</p>
              <p className="kpi-value">{kpis.totalOrders}</p>
            </div>

            <div className="kpi-card kpi-card-purple">
              <div className="kpi-header">
                <Users size={32} />
                <TrendingUp size={24} style={{ opacity: 0.7 }} />
              </div>
              <p className="kpi-label">Avg Order Value</p>
              <p className="kpi-value">{kpis.avgOrder} DA</p>
            </div>

            <div className="kpi-card kpi-card-orange">
              <div className="kpi-header">
                <MapPin size={32} />
                <TrendingUp size={24} style={{ opacity: 0.7 }} />
              </div>
              <p className="kpi-label">Top Wilaya</p>
              <p className="kpi-value">{kpis.topWilaya}</p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="charts-grid">
            {/* Monthly Trends */}
            {monthlyTrends.length > 0 && (
              <div className="chart-card">
                <h2>📈 Monthly Revenue Trends</h2>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={monthlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff20" />
                    <XAxis dataKey="month" stroke="#fff" />
                    <YAxis stroke="#fff" />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px' }} />
                    <Legend />
                    <Line type="monotone" dataKey="revenue" stroke="#3b82f6" strokeWidth={3} />
                    <Line type="monotone" dataKey="orders" stroke="#10b981" strokeWidth={3} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Category Distribution */}
            {categoryStats.length > 0 && (
              <div className="chart-card">
                <h2>🎯 Sales by Category</h2>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={categoryStats}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ category, percent }) => `${category} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="sales"
                    >
                      {categoryStats.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Wilaya Performance */}
            {wilayaDistribution.length > 0 && (
              <div className="chart-card">
                <h2>🗺️ Performance by Wilaya</h2>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={wilayaDistribution.slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff20" />
                    <XAxis dataKey="wilaya" stroke="#fff" />
                    <YAxis stroke="#fff" />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px' }} />
                    <Legend />
                    <Bar dataKey="revenue" fill="#3b82f6" />
                    <Bar dataKey="orders" fill="#10b981" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Category Stats */}
            {categoryStats.length > 0 && (
              <div className="chart-card">
                <h2>📊 Category Statistics</h2>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={categoryStats} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff20" />
                    <XAxis type="number" stroke="#fff" />
                    <YAxis dataKey="category" type="category" stroke="#fff" />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px' }} />
                    <Legend />
                    <Bar dataKey="orders" fill="#8b5cf6" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Data Table */}
          <div className="table-card">
            <h2>📋 Recent Transactions (Last 20)</h2>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Wilaya</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th style={{ textAlign: 'right' }}>Amount (DA)</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.slice(-20).reverse().map((transaction) => (
                    <tr key={transaction.id}>
                      <td>{transaction.id}</td>
                      <td>{transaction.wilaya}</td>
                      <td>{transaction.product}</td>
                      <td>
                        <span className="category-badge">{transaction.category}</span>
                      </td>
                      <td className="amount-cell">{transaction.amount.toLocaleString()}</td>
                      <td className="date-cell">{transaction.date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Footer Info */}
      <div className="footer-info">
        <h3>📚 Project Information</h3>
        <div className="info-grid">
          <div className="info-item">
            <p className="info-label">Problem Statement:</p>
            <p className="info-text">Analyzing Algerian e-commerce trends to optimize inventory, marketing, and regional distribution strategies.</p>
          </div>
          <div className="info-item">
            <p className="info-label">Data Sources:</p>
            <p className="info-text">
              • Business transactions (E-commerce platforms)<br/>
              • Regional sales data across Algerian wilayas<br/>
              • Customer demographics and purchase patterns
            </p>
          </div>
          <div className="info-item">
            <p className="info-label">Supported Formats:</p>
            <p className="info-text">CSV, Excel (.xlsx, .xls), XML, Database connections</p>
          </div>
          <div className="info-item">
            <p className="info-label">Current Data:</p>
            <p className="info-text">
              Source: {dataSource}<br/>
              Total Records: {transactions.length}<br/>
              Last Updated: {new Date().toLocaleString()}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;