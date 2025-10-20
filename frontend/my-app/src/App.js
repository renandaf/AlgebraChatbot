import React, { useState, useEffect } from "react";
import "./App.css";

function App() {
  const [messages, setMessages] = useState([]);
  var [input, setInput] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState("");

  const sendMessage = async () => {
    if (selectedImage) {
      setLoading(true);
       setMessages((prev) => [...prev, { sender: "user", text: "Detect text ...", type: 'text', }]);
       setMessages((prev) => [...prev, { sender: "bot", text: "Generate answer...", type: 'text', }]);
      setOcrResult('');
      const formData = new FormData();
      formData.append('file', selectedImage);
      try {
        const response = await fetch('http://localhost:8000/upload-image', {
          method: 'POST',
          body: formData,
        });

        const data = await response.json();
        if (data.text && data.text.length > 0) {
          setOcrResult(data.text.join('\n'));
          setMessages(prev => [
          ...prev.slice(0, messages.length),
           { sender: 'user', text: `<b>Text Scan Results :</b><br>${data.text.join('\n')}`, type: 'text' },
        ]);
        setMessages(prev => [
          ...prev.slice(0, messages.length + 1),
          { sender: "bot", text: `<b>Explanation :</b><br>${data.answer.replace(/\n/g, '<br>')}`, type: 'text', }
        ]);
        } else {
          setOcrResult('No text detected.');
          setMessages(prev => [
            ...prev,
            { sender: 'user', text: `No text detected.` },
          ]);
        }
      } catch (error) {
        setOcrResult('Failed to upload or process image.');
      } finally {
        setLoading(false);
      }
    } else {
      if (input.trim() === "") return;
      const userMessage = { sender: "user", text: input, type: 'text' };
      setMessages((prev) => [...prev, userMessage]);
      setInput("");
      setLoading(true);
      setMessages((prev) => [...prev, { sender: "bot", text: "Generate answer...", type: 'text', }]);
      try {
        const response = await fetch("http://localhost:8000/generate-answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: input }),
        });
        const data = await response.json();
        const botMessage = { sender: "bot", text: `<b>Explanation :</b><br>${data.answer.replace(/\n/g, '<br>')}`, type: 'text', };
        setMessages(prev => [
          ...prev.slice(0, messages.length + 1),
          botMessage
        ]);
      } catch (error) {
        setMessages((prev) => [
          ...prev,
          { sender: "bot", text: "Failed to contact API." },
        ]);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    setSelectedImage(file);
    setInput("");
  };

  const generateQuestion = async () => {
    setLoading(true);
    const response = await fetch('http://localhost:8000/random-question');
    const data = await response.json();
    const newQuestiontMessage = { sender: "bot", text: data.question, type: 'text' };
    const newOptionMessage = {
      sender: 'user',
      type: 'option',
      options: data.options,
      correct: data.correct,
      rationale: data.rationale,
      disabled: false
    };
    setMessages((prev) => [...prev, newQuestiontMessage]);
    setMessages((prev) => [...prev, newOptionMessage]);
  };

  const handleQuizAnswer = (selectedOption, msg, index) => {
    const isCorrect = selectedOption.startsWith(msg.correct);
    msg.disabled = true;
    const resultMessage = {
      sender: 'bot',
      text: isCorrect
        ? 'Your answer is correct!'
        : `Wrong. The correct answer is ${msg.correct}`,
      type: 'text'
    };

    const rationaleMessage = {
      sender: 'bot',
      text: `<b>Explanation:</b><br>${msg.rationale.replace(/\n/g, '<br>')}`,
      type: 'text'
    };

    setMessages(prev => [
      ...prev.slice(0, index + 1),
      resultMessage,
      rationaleMessage
    ]);
    setLoading(false);
  };

  return (
    <div className="app-container">
      <header className="app-header">
        🤖 <span>Teman Belajar Aljabar</span> 🤖
      </header>

      <div className="chat-box">
        {messages.map((msg, idx) => (
          <div key={idx} className={`message ${msg.sender}`}>
            {msg.type === 'option' ? (
              <div className="quiz-options">
                {msg.options.map((opt, i) => (
                  <button
                    disabled={msg.disabled}
                    key={i}
                    onClick={() => handleQuizAnswer(opt, msg, idx)}
                    className="quiz-button"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            ) : (
              <div dangerouslySetInnerHTML={{ __html: msg.text }} />
            )}
          </div>
        ))}
      </div>

      <div className="input-area">
        <input
          disabled={selectedImage == null ? false : true}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Write questions about algebra..."
        />
      </div>
      <div className="input-area">
        <input type="file" onChange={handleImageUpload} accept="image/*" />
      </div>

      <div className="extra-features">
        <button disabled={loading} className="kirim-btn" onClick={sendMessage}>
          {loading ? 'Loading...' : 'Send'}
        </button>
        <button disabled={loading} className="generate-btn" onClick={generateQuestion}>
          {loading ? "Cannot give questions now" : "Give questions"}
        </button>
      </div>
    </div>
  );
}

export default App;
