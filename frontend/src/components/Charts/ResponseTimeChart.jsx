import React from 'react';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

function ResponseTimeChart({ data }) {
  const chartData = {
    labels: data.map((d, i) => `Quiz ${i + 1}`),
    datasets: [{
      label: 'Response Time (s)',
      data: data.map(d => d.response_time),
      fill: true,
      borderColor: '#764ba2',
      backgroundColor: 'rgba(118, 75, 162, 0.1)',
      tension: 0.4,
      pointBackgroundColor: '#764ba2',
      pointBorderColor: '#fff',
      pointBorderWidth: 2,
      pointRadius: 6,
    }],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: { display: false },
      title: { display: true, text: 'Response Time Trend', font: { size: 16 } },
    },
    scales: {
      y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' } },
      x: { grid: { display: false } }
    },
  };

  return <Line data={chartData} options={options} />;
}

export default ResponseTimeChart;
