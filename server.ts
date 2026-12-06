import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  // Helper to resolve standard MIME types for PDF, Word, Excel, PowerPoint, and images
  const resolveDocumentMimeType = (fileName?: string, providedMime?: string): string | null => {
    const allowedExact = new Set([
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain',
      'text/csv',
      'image/png',
      'image/jpeg',
      'image/webp',
    ]);
    if (providedMime && allowedExact.has(providedMime.toLowerCase())) {
      return providedMime.toLowerCase();
    }
    const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
    const extMap: Record<string, string> = {
      pdf: 'application/pdf',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      txt: 'text/plain',
      csv: 'text/csv',
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      webp: 'image/webp',
    };
    return extMap[ext] || null;
  };

  // In-memory data store for visitors and support messages
  const visitors: any[] = [];
  const supportMessages: any[] = [];

  // Helper to get Google GenAI client
  const getAiClient = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return null;
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  };

  // API Routes
  app.post('/api/visitors', (req, res) => {
    const { email, name, device, browser, ip } = req.body;
    const visitorRecord = {
      id: Math.random().toString(36).substring(2, 9),
      email: email || 'مجهول',
      name: name || 'زائر',
      device: device || 'غير معروف',
      browser: browser || 'متصفح غير معروف',
      ip: ip || req.ip || '127.0.0.1',
      timestamp: new Date().toISOString(),
    };
    visitors.unshift(visitorRecord);
    if (visitors.length > 500) visitors.pop();
    res.json({ success: true, record: visitorRecord });
  });

  app.get('/api/visitors', (req, res) => {
    res.json(visitors);
  });

  app.post('/api/support', (req, res) => {
    const { name, email, message, phone } = req.body;
    const supportRecord = {
      id: Math.random().toString(36).substring(2, 9),
      name,
      email,
      message,
      phone: phone || '+962790000000',
      timestamp: new Date().toISOString(),
      status: 'معلق',
    };
    supportMessages.unshift(supportRecord);
    res.json({ success: true, record: supportRecord });
  });

  app.get('/api/support', (req, res) => {
    res.json(supportMessages);
  });

  // AI Chat endpoint using @google/genai
  app.post('/api/ai', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'مفتاح GEMINI_API_KEY غير مضبوط. يرجى التحقق من إعدادات المفاتيح (Settings > Secrets).'
        });
      }

      const { prompt, history, image } = req.body;
      
      const systemInstruction = `أنت مساعد ذكي خبير في الأمن السيبراني ومدرس مساعد لمادة "مقدمة في الأمن السيبراني" (عمل الطالب يزن السقار).
تغطي المادة مفاهيم:
1. تعريف الأمن السيبراني وأمن المعلومات (Information Security vs Cybersecurity) ومثلث CIA (Confidentiality, Integrity, Availability).
2. لماذا نحتاج الأمن السيبراني (الترابط، التهديدات، فقدان الحسابات والأموال). أمثلة يومية (رسائل واتساب وهمية، شبكات واي فاي عامة، كلمات مرور ضعيفة).
3. البيانات والمعلومات (Data vs Information): البيانات الخام (مثل IP أو اسم مستخدم) والمعلومات ذات المعنى (مثل كشف هجوم Brute Force). البيانات الكمية (Quantitative) والنوعية (Qualitative).
4. الخصوصية الرقمية (Digital Privacy): تعريفها، مصادر البيانات (User-provided, Automatically collected, Device-generated)، التهديدات (اختراق البيانات، التتبع، سرقة الهوية، المراقبة غير المصرح بها).
5. التشفير (Encryption): تعريف التشفير وفك التشفير، التشفير المتماثل (Symmetric) وغير المتماثل (Asymmetric) والتجزئة (Hashing). طرق التشفير البسيطة (Caesar Cipher بشفت +3 أو -2، Symbol Substitution، ASCII-based encryption).
6. التشفير الحديث والبروتوكولات: TLS, SSL, HTTPS, VPN, Digital Signatures (التوقيع الرقمي)، والتشفير الهجين (Hybrid Encryption في واتساب وجيميل).
أجب باللغة العربية الفصحى بشكل دقيق، احترافي، مشجع للطالب، ومفيد للامتحان. إذا أرفق الطالب صورة، قم بتحليلها وشرح ما فيها بوضوح.`;

      const modelName = 'gemini-4-hydrogen';
      
      const contents: any[] = [];
      if (history && Array.isArray(history)) {
        // Ensure conversation history starts with a user turn and alternates properly
        let started = false;
        let lastRole = '';
        for (const h of history) {
          if (!h || !h.text || (h.role !== 'user' && h.role !== 'model')) continue;
          if (!started && h.role !== 'user') continue;
          started = true;
          if (h.role === lastRole) continue;
          lastRole = h.role;
          contents.push({ role: h.role, parts: [{ text: String(h.text) }] });
        }
        // If last item in history is 'user', pop it so we don't have two consecutive 'user' turns
        if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
          contents.pop();
        }
      }

      const currentParts: any[] = [];
      if (image && typeof image === 'string') {
        const match = image.match(/^data:([^;]+);base64,(.+)$/);
        if (match) {
          currentParts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2]
            }
          });
        }
      }
      currentParts.push({ text: (prompt && String(prompt).trim()) || (image ? 'قم بتحليل هذه الصورة وشرحها في سياق الأمن السيبراني.' : 'اشرح لي مفهوم الأمن السيبراني باختصار') });

      contents.push({ role: 'user', parts: currentParts });

      const response = await ai.models.generateContent({
        model: modelName,
        contents: contents,
        config: {
          systemInstruction: systemInstruction,
        }
      });

      const replyText = response.text || 'عذراً، لم أتمكن من الحصول على رد.';
      res.json({ reply: replyText });
    } catch (err: any) {
      console.error('AI error:', err);
      const status = err?.status || 500;
      let errMsg = err?.message || 'حدث خطأ في الاتصال بالذكاء الاصطناعي';
      if (status === 403 || status === 400 || /API_KEY/i.test(errMsg)) {
        errMsg = 'يرجى التحقق من صلاحية مفتاح Gemini API في لوحة الإعدادات (Settings > Secrets).';
      } else if (status === 429) {
        errMsg = 'تم تجاوز حد الطلبات مؤقتاً، يرجى المحاولة بعد قليل.';
      }
      res.status(status).json({ error: errMsg });
    }
  });

  // Gemini AI Background Exam Performance Analyzer (Flexible Mastery Assessment)
  app.post('/api/exam/analyze-performance', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'مفتاح GEMINI_API_KEY غير مضبوط. يرجى التحقق من إعدادات المفاتيح (Settings > Secrets).'
        });
      }

      const { difficulty, score, total, details } = req.body;
      if (!Array.isArray(details) || details.length === 0) {
        return res.status(400).json({ error: 'تفاصيل الاختبار غير صالحة.' });
      }

      const difficultyLabels: Record<string, string> = {
        easy: 'السهل (التعريفات والأساسيات)',
        medium: 'المتوسط (التشفير والبيانات)',
        hard: 'الصعب (البروتوكولات الحديثة والتوقيع الرقمي)',
      };

      const formattedDetails = details.map((d: any, i: number) =>
        `س${i + 1}: ${d.question}\n- إجابة الطالب: ${d.selectedOption}\n- الإجابة الصحيحة: ${d.correctOption}\n- الحالة: ${d.isCorrect ? 'صحيحة' : 'خاطئة'}`
      ).join('\n\n');

      const prompt = `حلل أداء الطالب في اختبار مادة "مقدمة في الأمن السيبراني" بالمستوى ${difficultyLabels[difficulty] || difficulty}.
الدرجة: ${score} من ${total}.

تفاصيل إجابات الطالب:
${formattedDetails}

قيّم أداء الطالب وفق معايير مرنة وشاملة لا تكتفي بالدرجة الرقمية فقط، بل استنتج مستوى الفهم المفاهيمي، نقاط القوة، المفاهيم التي تحتاج مراجعة، والدرس الأنسب للمراجعة (من الدرس 1 إلى الدرس 5). أجب باللغة العربية الفصحى.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: 'أنت مقيم أكاديمي خبير في مادة مقدمة في الأمن السيبراني. قدّم تحليلاً دقيقاً وبنّاءً لأداء الطالب استناداً إلى إجاباته الفعلية.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              masteryLevel: {
                type: Type.STRING,
                description: 'تصنيف مستوى الإتقان بالعربية مثل: متميز، جيد جداً، متقدم، يحتاج مراجعة، مبتدئ',
              },
              summary: {
                type: Type.STRING,
                description: 'ملخص تحليلي مرن لمستوى فهم الطالب في الاختبار في جملتين إلى ثلاث جمل',
              },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'قائمة بالمفاهيم التي أتقنها الطالب بناءً على إجاباته الصحيحة',
              },
              areasToImprove: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'قائمة بالمفاهيم التي أخطأ فيها الطالب أو يحتاج لتعزيزها',
              },
              recommendedLesson: {
                type: Type.STRING,
                description: 'رقم وعنوان الدرس المقترح مراجعته من الدروس الخمسة',
              },
              studyAdvice: {
                type: Type.STRING,
                description: 'نصيحة عملية محددة للتحسن في المحاولة القادمة',
              },
            },
            required: ['masteryLevel', 'summary', 'strengths', 'areasToImprove', 'recommendedLesson', 'studyAdvice'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ analysis: parsed });
    } catch (err: any) {
      console.error('Exam performance analysis error:', err);
      const status = err?.status || 500;
      let errMsg = err?.message || 'حدث خطأ أثناء تحليل أداء الاختبار.';
      if (status === 403 || status === 400 || /API_KEY/i.test(errMsg)) {
        errMsg = 'يرجى التحقق من صلاحية مفتاح Gemini API في لوحة الإعدادات (Settings > Secrets).';
      }
      res.status(status).json({ error: errMsg });
    }
  });

  // Gemini AI Flexible Semantic Essay / Open-Ended Evaluator
  app.post('/api/exam/evaluate-essay', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'مفتاح GEMINI_API_KEY غير مضبوط. يرجى التحقق من إعدادات المفاتيح (Settings > Secrets).'
        });
      }

      const { question, studentAnswer, rubric } = req.body;
      if (!question || typeof studentAnswer !== 'string') {
        return res.status(400).json({ error: 'يرجى تزويد السؤال وإجابة الطالب.' });
      }

      const trimmed = studentAnswer.trim();
      if (!trimmed || trimmed.length < 3) {
        return res.json({
          evaluation: {
            isCorrect: false,
            scoreOutOf10: 0,
            feedback: 'لم يتم إدخال إجابة علمية صالحة للتقييم.',
            matchedConcepts: [],
            missingConcepts: ['تقديم إجابة واضحة تشرح المفهوم المطلوب'],
          },
        });
      }

      const prompt = `قم بتقييم إجابة الطالب التالية على سؤال مقالي في مادة "مقدمة في الأمن السيبراني".

السؤال: ${question}
المعايير العلمية المتوقعة (للمقارنة المرنة للمعنى وليس الحفظ الحرفي): ${rubric || 'الدقة العلمية وفهم المفهوم الأساسي في سياق الأمن السيبراني'}
إجابة الطالب: "${trimmed}"

تعليمات التقييم الصارمة والمرنة في آنٍ واحد:
1. إذا كانت إجابة الطالب عبارة عن حروف عشوائية أو كلام غير مفهوم (مثل "يسشيش" أو "asdf") أو فارغة أو خارج الموضوع تماماً، يجب وضع isCorrect = false و scoreOutOf10 = 0 وشرح سبب الرفض بوضوح.
2. إذا عبّر الطالب عن المفهوم الصحيح بأسلوبه الخاص دون التقيد بالنص الحرفي للكتاب، اعتبرها صحيحة أو صحيحة جزئياً وامنحه الدرجة المستحقة من 10 مع توضيح النقاط التي أصاب فيها والنقاط الناقصة إن وجدت.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: 'أنت مصحح أكاديمي صارم ودقيق، مرن مع صياغة الطالب الصحيحة، ولا تتساهل مطلقاً مع الإجابات العشوائية أو الخاطئة.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isCorrect: {
                type: Type.BOOLEAN,
                description: 'true فقط إذا حققت الإجابة فهماً علمياً مقبولاً (درجة 6 فأكثر)، وfalse إذا كانت خاطئة أو عشوائية',
              },
              scoreOutOf10: {
                type: Type.INTEGER,
                description: 'الدرجة المستحقة من 0 إلى 10',
              },
              feedback: {
                type: Type.STRING,
                description: 'تغذية راجعة واضحة ومحددة بالعربية تشرح سبب الدرجة',
              },
              matchedConcepts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'النقاط العلمية الصحيحة التي ذكرها الطالب',
              },
              missingConcepts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'النقاط العلمية المهمة التي غابت عن إجابة الطالب',
              },
            },
            required: ['isCorrect', 'scoreOutOf10', 'feedback', 'matchedConcepts', 'missingConcepts'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ evaluation: parsed });
    } catch (err: any) {
      console.error('Essay evaluation error:', err);
      const status = err?.status || 500;
      let errMsg = err?.message || 'حدث خطأ أثناء تقييم الإجابة المقالية.';
      if (status === 403 || status === 400 || /API_KEY/i.test(errMsg)) {
        errMsg = 'يرجى التحقق من صلاحية مفتاح Gemini API في لوحة الإعدادات (Settings > Secrets).';
      }
      res.status(status).json({ error: errMsg });
    }
  });

  // Document & File Analysis endpoint (PDF, DOCX, XLSX, PPTX) using gemini-4-hydrogen
  app.post('/api/analyze-document', async (req, res) => {
    let uploadedFileName: string | null = null;
    const ai = getAiClient();
    try {
      if (!ai) {
        return res.status(500).json({
          error: 'مفتاح GEMINI_API_KEY غير مضبوط. يرجى التحقق من إعدادات المفاتيح (Settings > Secrets).'
        });
      }

      const { fileDataBase64, fileName, mimeType, question } = req.body;
      if (!fileDataBase64 || typeof fileDataBase64 !== 'string') {
        return res.status(400).json({ error: 'يرجى إرفاق ملف صالح للتحليل.' });
      }

      const resolvedMime = resolveDocumentMimeType(fileName, mimeType);
      if (!resolvedMime) {
        return res.status(400).json({
          error: 'نوع الملف غير مدعوم. الأنواع المدعومة: PDF (.pdf), Word (.docx), Excel (.xlsx), PowerPoint (.pptx), والصور.'
        });
      }

      const base64Clean = fileDataBase64.includes(',')
        ? fileDataBase64.split(',')[1]
        : fileDataBase64;
      const fileBuffer = Buffer.from(base64Clean, 'base64');

      let filePart: any;
      // Use Files API for large files (> 12 MB decoded) or inlineData for standard files
      if (fileBuffer.byteLength > 12 * 1024 * 1024) {
        const blob = new Blob([fileBuffer], { type: resolvedMime });
        const uploaded = await ai.files.upload({
          file: blob,
          config: {
            mimeType: resolvedMime,
            displayName: (fileName || 'uploaded_document').slice(0, 120),
          },
        });
        uploadedFileName = uploaded.name || null;
        filePart = {
          fileData: {
            fileUri: uploaded.uri,
            mimeType: uploaded.mimeType || resolvedMime,
          },
        };
      } else {
        filePart = {
          inlineData: {
            mimeType: resolvedMime,
            data: base64Clean,
          },
        };
      }

      const userQuestion = typeof question === 'string' && question.trim()
        ? question.trim()
        : 'لخّص النقاط الرئيسية في هذا الملف، واستخرج البيانات والعناصر المهمة بشكل منظم.';

      const promptPart = {
        text: `قم بتحليل الملف المرفق ("${fileName || 'مستند'}") بدقة باللغة العربية استناداً إلى محتواه الفعلي فقط.
سؤال/طلب المستخدم: ${userQuestion}

استخرج:
1. عنواناً وصفياً للملف (documentTitle).
2. ملخصاً تنفيذياً واضحاً (summary).
3. قائمة بأهم النقاط والأفكار الرئيسية (keyPoints).
4. جدول بيانات أو مفاهيم منظمة مستخرجة من الملف على شكل أزواج (label, value) ضمن extractedData.
5. إجابة مباشرة ودقيقة ومبنية حصرياً على محتوى الملف لسؤال المستخدم (answer).`,
      };

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts: [filePart, promptPart] },
        config: {
          systemInstruction:
            'أنت محلل مستندات وخبير أمن سيبراني دقيق. التزم بمحتوى الملف المرفق فقط دون اختلاق معلومات غير موجودة فيه، وأجب باللغة العربية الفصحى.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              documentTitle: {
                type: Type.STRING,
                description: 'عنوان أو موضوع المستند المستنتج',
              },
              summary: {
                type: Type.STRING,
                description: 'ملخص شامل وموجز لمحتوى الملف',
              },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'أهم النقاط الرئيسية المستخلصة من الملف',
              },
              extractedData: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING, description: 'اسم البند أو الحقل أو المفهوم' },
                    value: { type: Type.STRING, description: 'القيمة أو الشرح المستخرج من الملف' },
                  },
                  required: ['label', 'value'],
                },
                description: 'بيانات أو عناصر منظمة مستخرجة من المستند',
              },
              answer: {
                type: Type.STRING,
                description: 'إجابة مباشرة ومرتبطة بسؤال المستخدم استناداً للملف',
              },
            },
            required: ['documentTitle', 'summary', 'keyPoints', 'extractedData', 'answer'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ analysis: parsed });
    } catch (err: any) {
      console.error('Document analysis error:', err);
      const status = err?.status || 500;
      let errMsg = err?.message || 'حدث خطأ أثناء تحليل المستند.';
      if (status === 403 || status === 400 || /API_KEY/i.test(errMsg)) {
        errMsg = 'يرجى التحقق من صلاحية مفتاح Gemini API في لوحة الإعدادات (Settings > Secrets).';
      } else if (status === 429) {
        errMsg = 'تم تجاوز حد الطلبات مؤقتاً، يرجى المحاولة بعد قليل.';
      }
      res.status(status).json({ error: errMsg });
    } finally {
      if (ai && uploadedFileName) {
        try {
          await ai.files.delete({ name: uploadedFileName });
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer();
