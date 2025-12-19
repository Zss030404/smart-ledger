import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Upload, 
  BarChart3, 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  Calendar, 
  FileText, 
  Trash2,
  AlertCircle,
  CheckCircle2,
  Filter,
  Sparkles,
  Loader2,
  MessageSquare,
  Send,
  Bot,
  User,
  PieChart,
  HardDrive,
  Save,
  FolderOpen,
  Download,
  Search,
  X
} from 'lucide-react';

// 简单的 UI 组件
const Card = ({ children, className = "" }) => (
  <div className={`bg-white rounded-xl shadow-sm border border-slate-100 ${className}`}>
    {children}
  </div>
);

const Button = ({ children, onClick, variant = "primary", className = "", icon: Icon, disabled = false, title = "" }) => {
  const baseStyle = "px-4 py-2 rounded-lg font-medium transition-all duration-200 flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100";
  const variants = {
    primary: "bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-200",
    secondary: "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50",
    danger: "bg-red-50 text-red-600 hover:bg-red-100",
    ghost: "text-slate-500 hover:bg-slate-100",
    magic: "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-indigo-200 hover:from-violet-700 hover:to-indigo-700",
    icon: "p-2 rounded-full hover:bg-slate-100 text-slate-600"
  };
  return (
    <button onClick={onClick} disabled={disabled} title={title} className={`${baseStyle} ${variants[variant]} ${className}`}>
      {Icon && <Icon size={18} className={disabled ? "animate-spin" : ""} />}
      {children}
    </button>
  );
};

export default function App() {
  const [transactions, setTransactions] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  
  // 列表筛选状态
  const [filterType, setFilterType] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterSource, setFilterSource] = useState('all');
  const [filterRemark, setFilterRemark] = useState('');

  // AI 相关状态
  const [aiReport, setAiReport] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { role: 'model', text: '你好！我是你的智能理财助手。我现在升级了，不仅能分析，还能帮你删除不想要的账单哦！试试说“帮我把最近一笔支出删掉”。' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatSending, setIsChatSending] = useState(false);
  const chatEndRef = useRef(null);

  // --- 本地存储逻辑 (Local Storage) ---
  
  useEffect(() => {
    const savedData = localStorage.getItem('my_ledger_data');
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        setTransactions(parsed);
        if (parsed.length > 0) {
           const years = [...new Set(parsed.map(t => new Date(t.date).getFullYear()))].sort();
           if (years.length > 0) {
               setSelectedYear(years[years.length - 1].toString());
           }
        }
      } catch (e) {
        console.error("读取本地数据失败", e);
      }
    }
  }, []);

  useEffect(() => {
    if (transactions.length > 0) {
      localStorage.setItem('my_ledger_data', JSON.stringify(transactions));
    }
  }, [transactions]);

  // --- 文件系统操作 ---

  const saveDataToFile = async () => {
    if (transactions.length === 0) {
      alert("当前没有数据可保存！");
      return;
    }
    const dataStr = JSON.stringify(transactions, null, 2);
    const fileName = `智能账本数据备份_${new Date().toISOString().split('T')[0]}.json`;
    try {
      if (window.showSaveFilePicker) {
        const handle = await window.showSaveFilePicker({
          suggestedName: fileName,
          types: [{ description: 'JSON Data', accept: { 'application/json': ['.json'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(dataStr);
        await writable.close();
        alert("保存成功！您可以随时打开这个文件恢复数据。");
      } else {
        const blob = new Blob([dataStr], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error("保存文件失败", err);
    }
  };

  const loadDataFromFile = async () => {
    try {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
          try {
            const loadedData = JSON.parse(event.target.result);
            if (Array.isArray(loadedData)) {
              if (window.confirm(`确认加载文件中的 ${loadedData.length} 条记录吗？\n这将覆盖当前的数据。`)) {
                setTransactions(loadedData);
                localStorage.setItem('my_ledger_data', JSON.stringify(loadedData));
                setActiveTab('dashboard');
                alert("数据恢复成功！");
              }
            } else {
              alert("文件格式不正确。");
            }
          } catch (error) {
            alert("文件解析失败。");
          }
        };
        reader.readAsText(file);
      };
      input.click();
    } catch (err) {
      console.error("加载文件失败", err);
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, activeTab]);

  // --- CSV 解析逻辑 (终极版：兼容拼多多 + 支付宝 + 微信) ---
  const parseCSV = (text, silent = false) => {
    const lines = text.split('\n');
    const result = [];
    
    let startRow = 0;
    // 列索引定义
    let typeIndex = -1;     // 收/支 (支付宝/微信)
    let amountIndex = -1;   // 金额 (支付宝/微信)
    let incomeIndex = -1;   // 收入金额 (拼多多)
    let expenseIndex = -1;  // 支出金额 (拼多多)
    
    let dateIndex = -1;
    let categoryIndex = -1; // 交易分类/交易类型
    let descIndex = -1;     // 备注
    let statusIndex = -1;   // 交易状态
    let productIndex = -1;  // 商品/说明
    let counterpartyIndex = -1; // 🌟 交易对方 (微信专用)
    
    let source = 'unknown';

    // 1. 智能寻找表头
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // 必须确保这一行有足够多的逗号，才认为是表头（防止误判统计行）
      if (line.split(',').length < 5) continue; 

      // 宽松匹配：只要包含时间，且包含 (金额 或 收/支 或 同时包含收入和支出)
      const hasTime = line.includes('时间') || line.includes('日期') || line.includes('交易时间');
      const hasAmount = line.includes('金额') || line.includes('收/支') || line.includes('收支') || (line.includes('收入') && line.includes('支出'));

      if (hasTime && hasAmount) {
        startRow = i + 1;
        // 处理引号并去除空格
        const headers = line.split(',').map(h => h.trim().replace(/^["']|["']$/g, ''));
        
        // --- 通用列识别 ---
        dateIndex = headers.findIndex(h => h.includes('时间') || h.includes('日期'));
        
        // 兼容：支付宝叫"交易分类"，微信叫"交易类型"
        categoryIndex = headers.findIndex(h => h === '交易分类' || h === '分类' || h === '交易类型' || h.includes('类型'));
        
        // 🌟 微信关键字段：交易对方
        counterpartyIndex = headers.findIndex(h => h === '交易对方' || h.includes('对方'));

        productIndex = headers.findIndex(h => h === '商品说明' || h === '商品' || (h.includes('商品') && !h.includes('备注'))); 
        descIndex = headers.findIndex(h => h.includes('备注')); 
        statusIndex = headers.findIndex(h => h.includes('状态') || h.includes('交易状态'));

        // --- 金额列识别策略 ---
        
        // 策略A：拼多多商家版 (双列金额)
        incomeIndex = headers.findIndex(h => h.includes('收入') && (h.includes('金额') || h.includes('元') || h === '收入'));
        expenseIndex = headers.findIndex(h => h.includes('支出') && (h.includes('金额') || h.includes('元') || h === '支出'));

        // 策略B：支付宝/微信 (单列金额 + 收/支列)
        typeIndex = headers.findIndex(h => h === '收/支' || h.includes('收/支') || h.includes('收支')); 
        amountIndex = headers.findIndex(h => h === '金额' || h === '交易金额' || h.includes('金额(元)') || (h.includes('金额') && !h.includes('收入') && !h.includes('支出')));
        
        // 来源识别
        if (text.includes('支付宝') || headers.some(h => h.includes('支付宝'))) source = 'alipay';
        else if (text.includes('微信') || headers.some(h => h.includes('微信'))) source = 'wechat';
        else source = 'custom';
        
        break;
      }
    }

    if (dateIndex === -1) {
      if (!silent) console.warn("未找到符合要求的表头行");
      return [];
    }

    // 2. 解析行数据
    for (let i = startRow; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      // 正则处理 CSV 的引号逗号问题
      const cols = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(c => {
         return c.trim().replace(/^["']|["']$/g, '').replace(/\t/g, ''); 
      });

      if (cols.length < 3) continue;

      // 1. 过滤：检查交易状态
      if (statusIndex > -1) {
          const status = cols[statusIndex];
          // 过滤失败、关闭、未付款的交易
          if (status && (status.includes('交易关闭') || status.includes('失败') || status.includes('未付款'))) {
              continue; 
          }
      }

      // 获取基础信息
      const categoryStr = categoryIndex > -1 ? cols[categoryIndex] : ''; 
      const productStr = productIndex > -1 ? cols[productIndex] : ''; 
      const dateStr = cols[dateIndex] ? cols[dateIndex].trim() : '';
      
      // 获取备注 (优先取CSV里的备注，如果没有，暂定为空)
      let description = descIndex > -1 ? cols[descIndex] : '';
      
      // 获取交易对方 (微信)
      const counterpartyStr = counterpartyIndex > -1 ? cols[counterpartyIndex] : '';

      // 🌟 微信专用逻辑：如果是转账/红包，将备注修改为交易对方
      if (counterpartyStr) {
          const cat = categoryStr.trim();
          if (cat === '转账' || cat === '微信红包' || cat === '微信红包(单发)' || cat.includes('微信红包')) {
              // 在备注前加上 "给 " 字，读起来更通顺，例如：给 张三
              description = `给 ${counterpartyStr}`; 
          }
      }

      // 如果备注依然为空，使用商品名称兜底
      if (!description || description === '/') {
          description = productStr;
      }

      // --- 金额与类型提取 ---
      let rawAmount = '0';
      let type = '支出'; // 默认值

      // 优先检查双列模式 (拼多多)
      if (incomeIndex > -1 && expenseIndex > -1) {
          const incStr = cols[incomeIndex] ? cols[incomeIndex].replace(/[¥,]/g, '') : '0';
          const expStr = cols[expenseIndex] ? cols[expenseIndex].replace(/[¥,]/g, '') : '0';
          
          const incVal = parseFloat(incStr);
          const expVal = parseFloat(expStr);

          if (!isNaN(incVal) && incVal > 0) {
              type = '收入';
              rawAmount = incStr;
          } else if (!isNaN(expVal) && expVal > 0) {
              type = '支出';
              rawAmount = expStr;
          } else {
              if (!isNaN(incVal) && incVal < 0) { type = '收入'; rawAmount = incStr; } 
              else if (!isNaN(expVal) && expVal < 0) { type = '支出'; rawAmount = expStr; } 
          }
      } 
      // 否则使用单列模式 (支付宝/微信)
      else if (amountIndex > -1) {
          rawAmount = cols[amountIndex] ? cols[amountIndex].replace(/[¥,]/g, '') : '0';
          const originalTypeStr = typeIndex > -1 ? cols[typeIndex] : '';
          
          // 处理 "不计收支" (支付宝/微信)
          if (originalTypeStr) {
              const typeStr = originalTypeStr.trim();
              if (typeStr === '不计收支' || typeStr === '/') {
                  continue; // 跳过不计收支的流水
              }
              if (typeStr.includes('收入') || typeStr.includes('转入')) type = '收入';
              else if (typeStr.includes('支出') || typeStr.includes('转出')) type = '支出';
          }
      } else {
          continue; 
      }

      // --- 分类处理 ---
      let finalCategory = categoryStr;
      if (!finalCategory || finalCategory === '/') {
           finalCategory = '未分类'; 
      }

      const amount = Math.abs(parseFloat(rawAmount));
      const validDate = new Date(dateStr);
      
      if (isNaN(amount) || amount === 0 || isNaN(validDate.getTime())) continue;

      result.push({
        id: `${source}-${i}-${Date.now()}-${Math.random()}`, 
        date: dateStr,
        type,
        amount,
        category: finalCategory, 
        description: description, // 最终确定的备注
        source
      });
    }
    return result;
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsLoading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const buffer = event.target.result;
      let parsedData = [];
      try {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
        parsedData = parseCSV(text, true);
      } catch (e) {}
      if (parsedData.length === 0) {
        try {
          const decoder = new TextDecoder("gb18030");
          const text = decoder.decode(buffer);
          parsedData = parseCSV(text, false);
        } catch (e) { console.error(e); }
      }
      if (parsedData.length > 0) {
        const newTransactions = [...transactions, ...parsedData];
        setTransactions(newTransactions);
        localStorage.setItem('my_ledger_data', JSON.stringify(newTransactions));
        setActiveTab('dashboard');
        alert(`成功导入 ${parsedData.length} 条记录！`);
      } else {
        alert("导入失败或未发现有效数据。");
      }
      setIsLoading(false);
      e.target.value = '';
    };
    reader.readAsArrayBuffer(file); 
  };

  const clearData = () => {
    if(window.confirm('确定要清空所有本地数据吗？此操作无法撤销！')) {
      setTransactions([]);
      localStorage.removeItem('my_ledger_data');
      setAiReport('');
    }
  };

  // --- 统计与 AI ---

  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      const date = new Date(t.date);
      const yearMatch = date.getFullYear().toString() === selectedYear;
      const monthMatch = selectedMonth === 'all' || (date.getMonth() + 1).toString() === selectedMonth;
      
      const typeMatch = filterType === 'all' || t.type === filterType;
      const categoryMatch = filterCategory === 'all' || t.category === filterCategory;
      const sourceMatch = filterSource === 'all' || 
                          (filterSource === 'wechat' && t.source === 'wechat') || 
                          (filterSource === 'alipay' && t.source === 'alipay') ||
                          (filterSource === 'other' && t.source !== 'wechat' && t.source !== 'alipay');
      const remarkMatch = !filterRemark || (t.description && t.description.toLowerCase().includes(filterRemark.toLowerCase()));

      return yearMatch && monthMatch && typeMatch && categoryMatch && sourceMatch && remarkMatch;
    }).sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [transactions, selectedYear, selectedMonth, filterType, filterCategory, filterSource, filterRemark]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    const catMap = {};
    filteredTransactions.forEach(t => {
      if (t.type === '收入') {
        income += t.amount;
      } else if (t.type === '支出') {
        expense += t.amount;
        catMap[t.category] = (catMap[t.category] || 0) + t.amount;
      }
    });
    const categories = Object.entries(catMap)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    return { income, expense, balance: income - expense, categories };
  }, [filteredTransactions]);

  const monthlyTrend = useMemo(() => {
    const months = Array(12).fill(0).map((_, i) => ({ month: i + 1, income: 0, expense: 0 }));
    transactions.forEach(t => {
      const d = new Date(t.date);
      if (d.getFullYear().toString() === selectedYear) {
        if (t.type === '收入') months[d.getMonth()].income += t.amount;
        if (t.type === '支出') months[d.getMonth()].expense += t.amount;
      }
    });
    return months;
  }, [transactions, selectedYear]);

  const callGeminiApi = async (prompt) => {
    // ⚠️ 关键修改：从环境变量中读取 API Key
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY; 
    
    if (!apiKey) return "请填入您的 API Key (请检查 .env 文件)。";
    
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });
    const data = await response.json();
    if (data.error) throw new Error(data.error.message);
    return data.candidates?.[0]?.content?.parts?.[0]?.text;
  };

  const generateAiReport = async () => {
    if (isAiLoading) return;
    setIsAiLoading(true);
    try {
      const topCategories = summary.categories.slice(0, 5).map(c => `${c.name} (${c.value.toFixed(0)}元)`).join(', ');
      const prompt = `分析用户 ${selectedYear}年 ${selectedMonth}月 财务数据。收入${summary.income}，支出${summary.expense}。前五支出：${topCategories}。给出简短幽默的理财建议。`;
      const text = await callGeminiApi(prompt);
      setAiReport(text || "AI 暂时无法生成报告。");
    } catch (error) {
      setAiReport("AI 请求失败，请检查网络或 Key。");
    } finally {
      setIsAiLoading(false);
    }
  };

  // --- 核心升级：Chat 处理逻辑 (增加删除功能) ---
  const handleSendChat = async () => {
    if (!chatInput.trim() || isChatSending) return;
    const userMsg = chatInput;
    setChatMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setChatInput('');
    setIsChatSending(true);
    
    try {
      // 1. 构建上下文，包含 ID，供 AI 识别
      // 限制上下文数量，防止 token 溢出
      const contextData = filteredTransactions.slice(0, 200).map(t => 
        `ID:${t.id} | 日期:${t.date} | 类型:${t.type} | 分类:${t.category} | 金额:${t.amount} | 备注:${t.description || '无'}`
      ).join('\n');

      const systemPrompt = `
        你是一个智能账本助手。用户正在查看 ${selectedYear}年 ${selectedMonth === 'all' ? '全年' : selectedMonth + '月'} 的账单。
        
        【当前显示的账单数据（部分）】：
        ${contextData}
        
        【你的能力】：
        1. 回答关于财务的统计、分析问题。
        2. **管理账单**：如果用户明确要求删除某些具体的账单（例如“删除第一条”、“删除所有备注包含‘测试’的记录”、“把那笔50元的星巴克删了”），你必须输出一个特殊的 JSON 指令，不要输出其他废话。
        
        【删除指令格式】：
        如果你决定执行删除操作，请严格只输出以下 JSON 格式（不要包含 markdown 代码块标记，只输出纯 JSON 字符串）：
        {"action": "delete", "ids": ["ID:xxx", "ID:yyy"]}
        
        注意：
        - "ids" 列表必须完全匹配上下文中提供的 ID 字段（例如 ID:wechat-1-...）。
        - 只有在用户明确要求“删除”或“移除”时才输出 JSON。
        - 如果是普通问答，请用中文正常回答，不要输出 JSON。
      `;

      const prompt = `${systemPrompt}\n\n用户问题: ${userMsg}`;
      const text = await callGeminiApi(prompt);
      
      // 2. 尝试解析 AI 返回的是不是 JSON 指令
      let isCommand = false;
      try {
          // 清理一下可能的 markdown 标记
          const cleanText = text.replace(/```json/g, '').replace(/```/g, '').trim();
          if (cleanText.startsWith('{') && cleanText.includes('"action": "delete"')) {
              const command = JSON.parse(cleanText);
              if (command.action === 'delete' && Array.isArray(command.ids) && command.ids.length > 0) {
                  isCommand = true;
                  
                  // 执行删除逻辑
                  // 这里的 ID 包含前缀 "ID:"，需要去掉
                  const idsToDelete = new Set(command.ids.map(id => id.replace('ID:', '')));
                  
                  // 过滤数据
                  const newTransactions = transactions.filter(t => !idsToDelete.has(t.id));
                  
                  // 更新状态和本地存储
                  setTransactions(newTransactions);
                  localStorage.setItem('my_ledger_data', JSON.stringify(newTransactions));
                  
                  setChatMessages(prev => [...prev, { 
                      role: 'model', 
                      text: `✅ 已为您成功删除 ${idsToDelete.size} 条记录。` 
                  }]);
              }
          }
      } catch (e) {
          // 解析失败说明不是指令，当做普通文本处理
          console.log("Not a command response", e);
      }

      if (!isCommand) {
          setChatMessages(prev => [...prev, { role: 'model', text: text || '抱歉，我没有理解这个问题。' }]);
      }

    } catch (error) {
      setChatMessages(prev => [...prev, { role: 'model', text: '连接 AI 服务出错，请检查网络。' }]);
    } finally {
      setIsChatSending(false);
    }
  };

  // --- 视图渲染函数 (修复焦点丢失的关键) ---

  const renderDashboard = () => (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-6 border-l-4 border-l-red-500">
            <p className="text-sm text-slate-500 font-medium">总支出</p>
            <h3 className="text-2xl font-bold text-slate-800 mt-1">¥ {summary.expense.toFixed(2)}</h3>
        </Card>
        <Card className="p-6 border-l-4 border-l-green-500">
            <p className="text-sm text-slate-500 font-medium">总收入</p>
            <h3 className="text-2xl font-bold text-slate-800 mt-1">¥ {summary.income.toFixed(2)}</h3>
        </Card>
        <Card className="p-6 border-l-4 border-l-blue-500">
            <p className="text-sm text-slate-500 font-medium">结余</p>
            <h3 className={`text-2xl font-bold mt-1 ${summary.balance >= 0 ? 'text-blue-600' : 'text-red-500'}`}>¥ {summary.balance.toFixed(2)}</h3>
        </Card>
      </div>

      {/* 修复：恢复 AI 分析卡片 */}
      <Card className="overflow-hidden border-indigo-100 shadow-indigo-50">
        <div className="p-6 bg-gradient-to-br from-white to-indigo-50/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2"><Sparkles className="text-indigo-500" size={20} />AI 财务分析师</h3>
              <p className="text-sm text-slate-500 mt-1">深度解读您的消费习惯 (Gemini Powered)</p>
            </div>
            {!aiReport && (
              <div className="flex gap-2">
                 <Button variant="secondary" onClick={() => setActiveTab('chat')} icon={MessageSquare}>去提问</Button>
                 <Button variant="magic" onClick={generateAiReport} disabled={isAiLoading || summary.expense === 0} icon={isAiLoading ? Loader2 : Sparkles}>
                  {isAiLoading ? '分析中...' : '生成分析报告'}
                </Button>
              </div>
            )}
          </div>
          {aiReport && (
            <div className="bg-white/80 backdrop-blur-sm p-5 rounded-lg border border-indigo-100 animate-in zoom-in-95 duration-300">
              <div className="prose prose-sm max-w-none text-slate-700 whitespace-pre-wrap leading-relaxed">{aiReport}</div>
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setAiReport('')} className="text-xs">收起</Button>
                <Button variant="ghost" onClick={generateAiReport} className="text-xs text-indigo-600">重新生成</Button>
              </div>
            </div>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-6 lg:col-span-2">
          <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2"><BarChart3 size={20} className="text-blue-500"/> {selectedYear}年 收支趋势</h3>
          <div className="h-64 flex items-end justify-between gap-2">
            {monthlyTrend.map((m) => {
              const maxVal = Math.max(...monthlyTrend.map(i => Math.max(i.income, i.expense)), 100);
              return (
                <div key={m.month} className="flex-1 flex flex-col items-center justify-end h-full group relative">
                  <div className="absolute bottom-full mb-2 hidden group-hover:block bg-slate-800 text-white text-xs p-2 rounded z-10 w-24 text-center">
                    {m.month}月<br/>收: {Math.round(m.income)}<br/>支: {Math.round(m.expense)}
                  </div>
                  <div className="w-full flex gap-1 items-end justify-center h-full px-0.5">
                    <div style={{ height: `${maxVal > 0 ? (m.income / maxVal) * 100 : 0}%` }} className="w-1/2 bg-green-400 rounded-t-sm opacity-80 hover:opacity-100 transition-all"></div>
                    <div style={{ height: `${maxVal > 0 ? (m.expense / maxVal) * 100 : 0}%` }} className="w-1/2 bg-red-400 rounded-t-sm opacity-80 hover:opacity-100 transition-all"></div>
                  </div>
                  <span className="text-xs text-slate-400 mt-2">{m.month}</span>
                </div>
              );
            })}
          </div>
        </Card>
        <Card className="p-6">
          <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2"><PieChart size={20} className="text-purple-500"/> 支出构成</h3>
          <div className="space-y-4 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
            {summary.categories.length === 0 ? <div className="text-center text-slate-400 py-10">暂无数据</div> : 
              summary.categories.map((cat, idx) => (
                <div key={idx} className="relative">
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium text-slate-700">{cat.name}</span>
                    <span className="text-slate-500">¥{cat.value.toFixed(0)}</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    <div className="bg-purple-500 h-2 rounded-full" style={{ width: `${Math.min((cat.value / summary.expense) * 100, 100)}%` }}></div>
                  </div>
                </div>
              ))
            }
          </div>
        </Card>
      </div>
    </div>
  );

  const renderChatView = () => (
    <div className="h-[calc(100vh-12rem)] flex flex-col animate-in slide-in-from-right-8 duration-300">
      <Card className="flex-1 flex flex-col overflow-hidden shadow-lg border-indigo-100">
        <div className="p-4 bg-indigo-50 border-b border-indigo-100 flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-500 rounded-full flex items-center justify-center text-white"><Sparkles size={20} /></div>
          <div><h3 className="font-bold text-slate-800">AI 助手</h3><p className="text-xs text-slate-500">已读取您的本地数据</p></div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
          {chatMessages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`flex gap-3 max-w-[85%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center mt-1 ${msg.role === 'user' ? 'bg-slate-200 text-slate-600' : 'bg-indigo-100 text-indigo-600'}`}>
                  {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
                </div>
                <div className={`p-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap shadow-sm ${msg.role === 'user' ? 'bg-blue-600 text-white rounded-tr-none' : 'bg-white text-slate-700 border border-slate-100 rounded-tl-none'}`}>
                  {msg.text}
                </div>
              </div>
            </div>
          ))}
          {isChatSending && <div className="flex justify-start"><div className="bg-white p-3 rounded-2xl border border-slate-100 text-slate-400 text-sm flex items-center gap-2"><Loader2 size={14} className="animate-spin" />AI 正在思考...</div></div>}
          <div ref={chatEndRef} />
        </div>
        <div className="p-4 bg-white border-t border-slate-100 flex gap-2">
            <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSendChat()} placeholder="问我任何问题... (试试: 删除星巴克的账单)" className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" disabled={isChatSending}/>
            <Button variant="magic" onClick={handleSendChat} disabled={isChatSending || !chatInput.trim()} className="px-3"><Send size={18} /></Button>
        </div>
      </Card>
    </div>
  );

  const renderListView = () => {
    // 动态计算当前可见的分类
    const availableCategories = Array.from(new Set(
        transactions.filter(t => {
            const date = new Date(t.date);
            const yearMatch = date.getFullYear().toString() === selectedYear;
            const monthMatch = selectedMonth === 'all' || (date.getMonth() + 1).toString() === selectedMonth;
            return yearMatch && monthMatch;
        }).map(t => t.category)
    )).sort();

    return (
    <Card className="overflow-hidden animate-in slide-in-from-right-8 duration-300">
      <div className="p-4 border-b border-slate-100 flex justify-between items-center">
        <h3 className="font-bold text-slate-800">全部交易明细</h3>
        <div className="flex gap-2">
            {(filterType !== 'all' || filterCategory !== 'all' || filterSource !== 'all' || filterRemark) && (
                <Button variant="ghost" onClick={() => {
                    setFilterType('all');
                    setFilterCategory('all');
                    setFilterSource('all');
                    setFilterRemark('');
                }} className="text-xs h-8 px-2 text-slate-400">
                    <X size={14} className="mr-1"/>清除筛选
                </Button>
            )}
            <Button variant="secondary" onClick={() => setActiveTab('dashboard')}>返回概览</Button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
            <tr>
              <th className="p-4 whitespace-nowrap w-24">日期</th>
              <th className="p-4 whitespace-nowrap w-24">
                  <div className="flex flex-col gap-1">
                      <span>类型</span>
                      <select 
                        value={filterType} 
                        onChange={e => setFilterType(e.target.value)}
                        className="text-xs border border-slate-200 rounded p-1 font-normal bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                          <option value="all">全部</option>
                          <option value="收入">收入</option>
                          <option value="支出">支出</option>
                      </select>
                  </div>
              </th>
              <th className="p-4 whitespace-nowrap w-32">
                  <div className="flex flex-col gap-1">
                      <span>分类</span>
                      <select 
                        value={filterCategory} 
                        onChange={e => setFilterCategory(e.target.value)}
                        className="text-xs border border-slate-200 rounded p-1 font-normal bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 max-w-[120px]"
                      >
                          <option value="all">全部</option>
                          {availableCategories.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                  </div>
              </th>
              <th className="p-4 whitespace-nowrap">
                  <div className="flex flex-col gap-1">
                      <span>备注</span>
                      <div className="relative">
                        <input 
                            type="text" 
                            placeholder="搜索..." 
                            value={filterRemark}
                            onChange={e => setFilterRemark(e.target.value)}
                            className="text-xs border border-slate-200 rounded p-1 pl-6 font-normal w-full bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        <Search size={12} className="absolute left-1.5 top-1.5 text-slate-400 pointer-events-none"/>
                      </div>
                  </div>
              </th>
              <th className="p-4 whitespace-nowrap w-24">
                  <div className="flex flex-col gap-1">
                      <span>来源</span>
                      <select 
                        value={filterSource} 
                        onChange={e => setFilterSource(e.target.value)}
                        className="text-xs border border-slate-200 rounded p-1 font-normal bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                          <option value="all">全部</option>
                          <option value="wechat">微信</option>
                          <option value="alipay">支付宝</option>
                          <option value="other">其他</option>
                      </select>
                  </div>
              </th>
              <th className="p-4 text-right whitespace-nowrap w-24">金额</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredTransactions.length === 0 ? (
                <tr>
                    <td colSpan="6" className="p-8 text-center text-slate-400">没有找到匹配的记录</td>
                </tr>
            ) : (
                filteredTransactions.map(t => (
                <tr key={t.id} className="hover:bg-slate-50">
                    <td className="p-4 text-slate-600 whitespace-nowrap">{t.date}</td>
                    <td className="p-4 whitespace-nowrap"><span className={`px-2 py-1 rounded text-xs ${t.type === '收入' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-700'}`}>{t.type}</span></td>
                    <td className="p-4 text-slate-800 font-medium whitespace-nowrap">{t.category}</td>
                    <td className="p-4 text-slate-500 text-xs max-w-[200px] truncate" title={t.description}>{t.description}</td>
                    <td className="p-4 text-slate-500 whitespace-nowrap">{t.source === 'wechat' ? '微信' : t.source === 'alipay' ? '支付宝' : '其他'}</td>
                    <td className={`p-4 text-right font-bold whitespace-nowrap ${t.type === '收入' ? 'text-green-600' : 'text-slate-800'}`}>{t.type === '收入' ? '+' : '-'}{t.amount.toFixed(2)}</td>
                </tr>
                ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
    );
  };

  const renderImportView = () => (
    <div className="max-w-2xl mx-auto space-y-6 animate-in zoom-in-95 duration-300">
      <Card className="p-8 text-center space-y-6 border-dashed border-2 border-slate-200">
        <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mx-auto text-blue-500"><Upload size={32} /></div>
        <div><h2 className="text-xl font-bold text-slate-800">导入账单</h2><p className="text-slate-500 mt-2">支持微信/支付宝 CSV (导入后自动保存)</p></div>
        <div className="relative inline-block">
          <input type="file" accept=".csv" onChange={handleFileUpload} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" disabled={isLoading}/>
          <Button className="pointer-events-none">{isLoading ? '正在处理...' : '选择文件'}</Button>
        </div>
      </Card>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-12">
      <header className="bg-white shadow-sm sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 text-blue-600"><div className="p-2 bg-blue-100 rounded-lg"><FileText size={24} /></div><h1 className="text-xl font-bold tracking-tight text-slate-800">我的智能账本</h1></div>
          <nav className="flex gap-1 overflow-x-auto no-scrollbar items-center">
            {[
              { id: 'dashboard', label: '概览', icon: BarChart3 },
              { id: 'chat', label: 'AI 助手', icon: Sparkles, magic: true },
              { id: 'list', label: '明细', icon: FileText },
              { id: 'import', label: '导入', icon: Upload },
            ].map(item => (
              <button key={item.id} onClick={() => setActiveTab(item.id)} className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-all whitespace-nowrap ${activeTab === item.id ? (item.magic ? 'bg-indigo-50 text-indigo-700 border border-indigo-100' : 'bg-blue-50 text-blue-700') : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'}`}>
                <item.icon size={16} className={item.magic ? "text-indigo-500" : ""} />{item.label}
              </button>
            ))}
            <div className="w-px h-6 bg-slate-200 mx-1"></div>
            <button onClick={saveDataToFile} title="保存所有数据到电脑文件" className="px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 flex items-center gap-2 transition-all active:scale-95">
              <Save size={16} /> <span className="hidden sm:inline">保存数据</span>
            </button>
            <button onClick={loadDataFromFile} title="从电脑文件恢复数据" className="px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 flex items-center gap-2 transition-all active:scale-95">
              <FolderOpen size={16} /> <span className="hidden sm:inline">打开文件</span>
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {activeTab !== 'import' && (
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8 bg-white p-4 rounded-xl shadow-sm border border-slate-100">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-slate-600"><Filter size={18} /><span className="font-medium text-sm">筛选:</span></div>
              <select value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} className="bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-lg block p-2">
                {Array.from(new Set(transactions.map(t => new Date(t.date).getFullYear()))).sort().reverse().map(y => <option key={y} value={y}>{y}年</option>)}
              </select>
              <select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-lg block p-2">
                <option value="all">全年</option>{Array.from({length: 12}, (_, i) => i + 1).map(m => <option key={m} value={m}>{m}月</option>)}
              </select>
            </div>
            <div className="flex items-center gap-4 text-sm text-slate-500">
              <span className="flex items-center gap-1 text-gray-500"><HardDrive size={14}/> 数据在本地缓存中</span>
              <Button variant="danger" onClick={clearData} icon={Trash2} className="px-3 py-1.5 text-xs h-8">清空数据</Button>
            </div>
          </div>
        )}

        {transactions.length === 0 && activeTab !== 'import' ? (
           <div className="text-center py-20 animate-in fade-in">
             <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-6 text-slate-400"><Calendar size={40} /></div>
             <h2 className="text-2xl font-bold text-slate-800 mb-2">欢迎使用智能账本</h2>
             <p className="text-slate-500 mb-8 max-w-md mx-auto">数据默认保存在浏览器缓存中。您也可以点击顶部的“保存数据”按钮将其备份到电脑文件夹。</p>
             <Button onClick={() => setActiveTab('import')} icon={Upload} className="mx-auto">导入账单</Button>
           </div>
        ) : (
          <>
            {activeTab === 'dashboard' && renderDashboard()}
            {activeTab === 'chat' && renderChatView()}
            {activeTab === 'list' && renderListView()}
            {activeTab === 'import' && renderImportView()}
          </>
        )}
      </main>
    </div>
  );
}