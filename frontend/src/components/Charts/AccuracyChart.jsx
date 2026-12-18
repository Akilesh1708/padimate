import React from 'react';
import { Doughnut } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';

ChartJS.register(ArcElement, Tooltip, Legend);

function AccuracyChart({ correct = 0, incorrect = 0 }) {
  const data = {
    labels: ['Correct', 'Incorrect'],
    datasets: [{
      data: [correct, incorrect],
      backgroundColor: ['#4CAF50', '#f44336'],
      borderWidth: 0,
      hoverOffset: 4,
    }],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: { position: 'bottom' },
      title: { display: true, text: 'Overall Accuracy', font: { size: 16 } },
    },
    cutout: '60%',
  };

  return <Doughnut data={data} options={options} />;
}

export default AccuracyChart;
