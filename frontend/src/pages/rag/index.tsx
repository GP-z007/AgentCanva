import Header from '@/components/Header'
import { KnowledgeBases } from '@/components/rag/KnowledgeBases'

export default function RAGPage() {
    return (
        <div className="App relative min-w-0 overflow-x-hidden bg-[#FFFFFF]">
            <Header activePage="rag" />
            <div className="mx-auto w-full max-w-7xl p-4 sm:p-6">
                <KnowledgeBases />
            </div>
        </div>
    )
}
