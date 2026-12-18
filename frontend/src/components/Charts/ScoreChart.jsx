import React from 'react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

function ScoreChart({ data }) {
  const chartData = {
    labels: data.map(d => d.quiz_title?.substring(0, 15) || 'Quiz'),
    datasets: [
      {
        label: 'Score (%)',
        data: data.map(d => d.score),
        backgroundColor: 'rgba(102, 126, 234, 0.6)',
        borderColor: '#667eea',
        borderWidth: 2,
        borderRadius: 8,
      }
    ],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: { display: false },
      title: { display: true, text: 'Quiz Scores', font: { size: 16 } },
    },
    scales: {
      y: { beginAtZero: true, max: 100, grid: { color: 'rgba(0,0,0,0.05)' } },
      x: { grid: { display: false } }
    },
  };

  return <Bar data={chartData} options={options} />;
}

export default ScoreChart;
